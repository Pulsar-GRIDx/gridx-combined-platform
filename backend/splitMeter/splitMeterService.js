// Split-meter status: ingestion of the Indoor Unit's report and the read
// models used by the web interface, the Maintenance app and the customer app.
// Tables: migrations/20261222_split_meter.js. Report format: docs/split-meter-api.md.
const db = require('../config/db');

const DRN_RE = /^\d{13}$/;
const CLASSES = ['SPLIT', 'STANDARD'];
// Indoor Unit (IN-2.5.0) reports every 600 s by default (CLOUD PERIOD, min 120 s)
// and 20 s after events; 3 missed reports = offline.
const INDOOR_ONLINE_S = 31 * 60;
// Outdoor values older than this are not copied into the reading tables.
const OUTDOOR_FRESH_S = 10 * 60;

function q(sql, params) {
  return new Promise((resolve, reject) => db.query(sql, params || [], (e, r) => (e ? reject(e) : resolve(r))));
}

// ── input normalisation (the report comes from a device over GPRS) ──────────
function str(v, max) {
  if (v === undefined || v === null) return null;
  const s = String(v).replace(/[\u0000-\u001f]/g, ' ').trim();
  return s ? s.slice(0, max) : null;
}
function num(v, min, max) {
  const n = Number(v);
  if (v === undefined || v === null || v === '' || !Number.isFinite(n)) return null;
  return Math.min(Math.max(n, min), max);
}
function flag(v) {
  if (v === undefined || v === null) return null;
  return v === true || v === 1 || v === '1' ? 1 : 0;
}
function digits(v, min, max) {
  const s = str(v, max);
  return s && new RegExp('^\\d{' + min + ',' + max + '}$').test(s) ? s : null;
}

function normalise(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('report must be a JSON object');
  if (Number(body.v) !== 1) throw badRequest('unsupported report version');
  const cls = str(body.cls, 16);
  if (cls && !CLASSES.includes(cls)) throw badRequest('unknown meter class');
  const ind = body.in || {}, out = body.out || {}, plc = body.plc || {}, gsm = body.gsm || {}, sts = body.sts || {}, gey = body.geyser || {};
  const outAge = num(out.age, 0, 10 * 365 * 86400);
  const src = str(out.src, 12);
  const r = {
    meter_class: cls || 'SPLIT',
    ts: num(body.ts, 0, 4102444800) || 0,
    indoor_serial: str(ind.sn, 32), indoor_device_id: str(ind.id, 16), indoor_fw: str(ind.fw, 40),
    indoor_hw: str(ind.hw, 40), indoor_uptime_s: num(ind.up, 0, 4294967295),
    outdoor_serial: str(out.sn, 32), outdoor_device_id: str(out.id, 16), outdoor_fw: str(out.fw, 40),
    outdoor_hw: str(out.hw, 40), outdoor_age_s: outAge, outdoor_data_source: src,
    pair_id: str(plc.pair, 8), pair_commissioned: flag(plc.com), plc_state: str(plc.st, 24),
    plc_session_up: flag(plc.ses), plc_mains_tx: flag(plc.tx), plc_sessions: num(plc.n, 0, 4294967295),
    plc_losses: num(plc.loss, 0, 4294967295), plc_last_rx_s: num(plc.rx, -1, 2147483647),
    credit_kwh: num(out.cr, -99999999, 99999999), credit_valid: flag(out.crv), credit_age_s: num(out.cra, -1, 2147483647),
    load_on: flag(out.ld), load_cmd: flag(out.lc), meter_state: str(out.ms, 24), prepaid_state: str(out.ps, 24),
    voltage: num(out.v, 0, 999), current_a: num(out.i, 0, 9999), power_w: num(out.p, -999999, 999999),
    apparent_va: num(out.va, 0, 999999), power_factor: num(out.pf, -1, 1), energy_kwh: num(out.e, 0, 99999999999),
    gsm_state: str(gsm.st, 32), sim_state: str(gsm.sim, 24), iccid: digits(gsm.iccid, 18, 22), imei: digits(gsm.imei, 14, 17),
    operator_name: str(gsm.op, 32), csq: num(gsm.csq, 0, 99), creg: num(gsm.creg, -1, 10), gprs: flag(gsm.gprs),
    sim_phone: str(gsm.ph, 20),
    last_token_result: str(sts.res, 64), last_token_channel: str(sts.ch, 12), last_token_age_s: num(sts.age, 0, 4294967295),
    geyser_on: flag(gey.on), geyser_ctl: flag(gey.ctl),
    events: (Array.isArray(body.ev) ? body.ev : []).slice(0, 10).map((e) => ({
      type: str(Array.isArray(e) ? e[0] : e && e.t, 32), detail: str(Array.isArray(e) ? e[1] : e && e.d, 255),
    })).filter((e) => e.type && /^[a-z_]+$/.test(e.type)),
  };
  return r;
}

function badRequest(msg) { const e = new Error(msg); e.status = 400; return e; }

// ── ingestion ───────────────────────────────────────────────────────────────
const lastIngest = new Map();
let powerSkipNoted = false;
const MIN_INTERVAL_MS = 15000;

async function ingestReport(drn, body, verified, models) {
  if (!DRN_RE.test(String(drn))) throw badRequest('DRN must be 13 digits');
  const r = normalise(body);
  const now = Date.now();
  if (lastIngest.has(drn) && now - lastIngest.get(drn) < MIN_INTERVAL_MS) {
    const e = new Error('report rate limit'); e.status = 429; throw e;
  }
  lastIngest.set(drn, now);

  const prev = (await q('SELECT * FROM MeterSplitStatus WHERE DRN = ?', [drn]))[0] || null;
  // DRN collision guard: a different Indoor Unit must not take over an existing
  // split-meter record. A report signed with the key pinned to this DRN
  // (verified) is accepted, because that is how a replaced unit re-registers.
  if (prev && !verified && prev.indoor_device_id && r.indoor_device_id && prev.indoor_device_id !== r.indoor_device_id) {
    await q('INSERT INTO MeterSplitEvents (DRN, event_type, detail, source) VALUES (?, ?, ?, ?)',
      [drn, 'drn_conflict', ('unverified report from Indoor ' + r.indoor_device_id + ' rejected; record belongs to ' + prev.indoor_device_id).slice(0, 255), 'backend']);
    const e = new Error('DRN ' + drn + ' is registered to a different Indoor Unit'); e.status = 409; throw e;
  }
  const json = JSON.stringify(body).slice(0, 8000);
  const outdoorReport = r.outdoor_age_s !== null && r.outdoor_data_source && r.outdoor_data_source !== 'NONE'
    ? new Date(now - r.outdoor_age_s * 1000) : null;
  const tokenAt = r.last_token_result && r.last_token_age_s !== null ? new Date(now - r.last_token_age_s * 1000) : null;

  const cols = {
    identity_verified: verified ? 1 : 0,
    indoor_serial: r.indoor_serial, indoor_device_id: r.indoor_device_id, indoor_fw: r.indoor_fw, indoor_hw: r.indoor_hw,
    indoor_uptime_s: r.indoor_uptime_s, indoor_last_seen: new Date(now),
    outdoor_serial: r.outdoor_serial, outdoor_device_id: r.outdoor_device_id, outdoor_fw: r.outdoor_fw, outdoor_hw: r.outdoor_hw,
    outdoor_last_report: outdoorReport, outdoor_data_source: r.outdoor_data_source,
    pair_id: r.pair_id, pair_commissioned: r.pair_commissioned, plc_state: r.plc_state, plc_session_up: r.plc_session_up,
    plc_mains_tx: r.plc_mains_tx, plc_sessions: r.plc_sessions, plc_losses: r.plc_losses, plc_last_rx_s: r.plc_last_rx_s,
    credit_kwh: r.credit_kwh, credit_valid: r.credit_valid, credit_age_s: r.credit_age_s, load_on: r.load_on,
    meter_state: r.meter_state, prepaid_state: r.prepaid_state, voltage: r.voltage, current_a: r.current_a,
    power_w: r.power_w, energy_kwh: r.energy_kwh,
    gsm_state: r.gsm_state, sim_state: r.sim_state, iccid: r.iccid, imei: r.imei, operator_name: r.operator_name,
    csq: r.csq, creg: r.creg, gprs: r.gprs, sim_phone: r.sim_phone, last_report_json: json,
  };
  if (tokenAt) Object.assign(cols, { last_token_result: r.last_token_result, last_token_channel: r.last_token_channel, last_token_at: tokenAt });
  // Keep the last known Outdoor identity when this report has none (link down).
  for (const k of ['outdoor_serial', 'outdoor_device_id', 'outdoor_fw', 'outdoor_hw', 'outdoor_last_report', 'pair_id']) {
    if (cols[k] === null && prev) delete cols[k];
  }
  // The meter reports its own class; an explicit classification by staff wins.
  const keys = Object.keys(cols);
  const insertCols = ['DRN', 'meter_class'].concat(keys, ['report_count']);
  const values = [drn, r.meter_class].concat(keys.map((k) => cols[k]), [1]);
  await q('INSERT INTO MeterSplitStatus (' + insertCols.join(', ') + ') VALUES (' + insertCols.map(() => '?').join(', ') + ') ' +
    'ON DUPLICATE KEY UPDATE ' + keys.map((k) => k + ' = VALUES(' + k + ')').join(', ') +
    ', meter_class = IF(classified_by IS NULL, VALUES(meter_class), meter_class), report_count = report_count + 1', values);

  await q("INSERT INTO MeterLastSeen (DRN, last_seen, last_topic, message_count) VALUES (?, NOW(), 'split_status', 1) " +
    "ON DUPLICATE KEY UPDATE last_seen = NOW(), last_topic = 'split_status', message_count = message_count + 1", [drn]);

  // communication log: transitions + the meter's own events
  const events = [];
  if (!prev) events.push(['registered', 'first split-meter report (' + (r.indoor_fw || '?') + ', identity ' + (verified ? 'verified' : 'unverified') + ')']);
  else {
    if (r.plc_session_up !== null && prev.plc_session_up !== null && Number(prev.plc_session_up) !== r.plc_session_up)
      events.push(['plc_link', 'PLC session ' + (r.plc_session_up ? 'UP' : 'DOWN') + ' (' + (r.plc_state || '?') + ')']);
    if (r.gsm_state && prev.gsm_state && prev.gsm_state !== r.gsm_state)
      events.push(['gsm', 'GSM ' + prev.gsm_state + ' -> ' + r.gsm_state]);
    if (r.indoor_fw && prev.indoor_fw && prev.indoor_fw !== r.indoor_fw) events.push(['firmware', 'Indoor firmware ' + prev.indoor_fw + ' -> ' + r.indoor_fw]);
    if (r.outdoor_fw && prev.outdoor_fw && prev.outdoor_fw !== r.outdoor_fw) events.push(['firmware', 'Outdoor firmware ' + prev.outdoor_fw + ' -> ' + r.outdoor_fw]);
    if (Number(prev.identity_verified) !== (verified ? 1 : 0)) events.push(['identity', verified ? 'meter identity verified (signed registration)' : 'meter identity NOT verified']);
    // geyser relay transitions (the Indoor Unit switches it locally): the customer's "on since" comes from these
    const pg = geyserFrom(prev.last_report_json);
    if (r.geyser_on !== null && pg && pg.on !== null && pg.on !== !!r.geyser_on) events.push(['geyser', 'Geyser ' + (r.geyser_on ? 'ON' : 'OFF')]);
  }
  // the Indoor Unit reports some of the same transitions itself: keep one copy
  for (const e of r.events) if (!events.some(([t, d]) => t === e.type && d === e.detail)) events.push([e.type, e.detail]);
  for (const [t, d] of events) await q('INSERT INTO MeterSplitEvents (DRN, event_type, detail) VALUES (?, ?, ?)', [drn, t, d]);

  // Readings into the existing tables, only when they are real and current:
  // received over the physical PLC link and not older than OUTDOOR_FRESH_S.
  const fresh = r.outdoor_data_source === 'PLC' && r.outdoor_age_s !== null && r.outdoor_age_s <= OUTDOOR_FRESH_S;
  const rt = r.ts || Math.floor(now / 1000);
  const writes = [];
  if (models) {
    // MeteringPower needs reactive power, temperature and frequency (NOT NULL),
    // which the split meter does not report: skip it rather than store zeros.
    if (fresh && r.voltage !== null && !powerSkipNoted) {
      powerSkipNoted = true;
      console.warn('[split-meter] MeteringPower not written for split meters: reactive power, temperature and frequency are not reported');
    }
    if (fresh && r.credit_valid && r.credit_kwh !== null)
      writes.push(['MeterCumulativeEnergyUsage', models.energy, [r.energy_kwh !== null ? Math.round(r.energy_kwh * 1000) : null, 0, r.credit_kwh, 0, 0, 0, rt, 0]]);
    if (fresh && r.load_on !== null) writes.push(['MeterLoadControl', models.load, [r.geyser_on || 0, r.geyser_ctl || 0, r.load_on, r.load_cmd !== null ? r.load_cmd : r.load_on]]);
    if (r.gsm_state && r.csq !== null) writes.push(['MeterCellularNetworkProperties', models.cell, [r.csq, r.operator_name || '', r.sim_phone || '', r.imei || '', rt]]);
  }
  const written = [];
  for (const [table, Model, arr] of writes) {
    try {
      await new Promise((resolve, reject) => Model.create(new Model(drn, arr), (e) => (e ? reject(e) : resolve())));
      written.push(table);
    } catch (e) {
      console.error('[split-meter] %s insert for %s failed: %s', table, drn, e.message);
    }
  }
  return { created: !prev, events: events.length, readings: written, outdoorFresh: fresh };
}

// ── read models ─────────────────────────────────────────────────────────────
function ageS(d) { return d ? Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 1000)) : null; }

// ── connectivity status ─────────────────────────────────────────────────────
// Decided from the time of the last report that actually reached the backend,
// never from the units' local (PLC) state alone. The Indoor Unit reports every
// 600 s; HEARTBEAT_TIMEOUT_S (= INDOOR_ONLINE_S, 31 min) allows three missed
// reports. Beyond OFFLINE_AFTER_S the meter is OFFLINE outright.
const HEARTBEAT_TIMEOUT_S = INDOOR_ONLINE_S;
const OFFLINE_AFTER_S = 24 * 3600;
const CONNECTIVITY_LABELS = {
  ONLINE: 'Online', PLC_DISCONNECTED: 'PLC Disconnected', GSM_DISCONNECTED: 'GSM Disconnected',
  CLOUD_CONNECTION_LOST: 'Cloud Connection Lost', OFFLINE: 'Offline', UNKNOWN: 'No Recent Telemetry',
};
function connectivity(row) {
  const last = row ? row.indoor_last_seen : null;
  const age = ageS(last);
  let status, reason;
  if (age === null) {
    status = 'UNKNOWN'; reason = 'No report from this meter has reached the backend yet';
  } else if (age <= HEARTBEAT_TIMEOUT_S) {
    if (row.plc_session_up === 0 || row.plc_session_up === false) {
      status = 'PLC_DISCONNECTED';
      reason = 'Indoor Unit reports to the cloud, but has no PLC session to the Outdoor Unit' +
        (row.plc_mains_tx === 0 ? ' (mains PLC transmit is disabled)' : '');
    } else {
      status = 'ONLINE'; reason = 'Reported ' + age + ' s ago (timeout ' + HEARTBEAT_TIMEOUT_S + ' s)';
    }
  } else if (age > OFFLINE_AFTER_S) {
    status = 'OFFLINE'; reason = 'No report for more than 24 h';
  } else if (row.creg !== null && row.creg !== 1 && row.creg !== 5) {
    status = 'GSM_DISCONNECTED'; reason = 'No report for ' + Math.round(age / 60) + ' min; last report said the modem was not registered on the GSM network';
  } else {
    status = 'CLOUD_CONNECTION_LOST'; reason = 'No report for ' + Math.round(age / 60) + ' min; the modem was registered at the last report';
  }
  return { status: status, label: CONNECTIVITY_LABELS[status], reason: reason, lastSeen: last || null, ageS: age,
    heartbeatTimeoutS: HEARTBEAT_TIMEOUT_S };
}


// Geyser relay as last reported by the Indoor Unit (not a column: read from
// the stored report). null when the unit did not report it.
function geyserFrom(json) {
  try {
    const g = json ? (JSON.parse(json) || {}).geyser : null;
    if (!g || typeof g !== 'object') return null;
    const f = (v) => (v === undefined || v === null ? null : !!Number(v));
    return { on: f(g.on), controlled: f(g.ctl) };
  } catch (e) { return null; }
}

function view(row, provisioned) {
  if (!row) return null;
  const indoorAge = ageS(row.indoor_last_seen);
  const indoorOnline = indoorAge !== null && indoorAge <= INDOOR_ONLINE_S;
  const outdoorAge = ageS(row.outdoor_last_report);
  return {
    drn: row.DRN,
    meterClass: row.meter_class,
    classifiedBy: row.classified_by || null,
    classifiedAt: row.classified_at || null,
    provisioned: provisioned === undefined ? undefined : !!provisioned,
    identityVerified: !!row.identity_verified,
    lastCommunication: row.indoor_last_seen,
    lastCommunicationAgeS: indoorAge,
    reportCount: row.report_count,
    drnCheck: require('../lib/drn').check(row.DRN),
    connectivity: connectivity(row),
    indoor: {
      online: indoorOnline, serial: row.indoor_serial, deviceId: row.indoor_device_id, firmware: row.indoor_fw,
      hardware: row.indoor_hw, uptimeS: row.indoor_uptime_s, lastSeen: row.indoor_last_seen,
    },
    outdoor: {
      // The Outdoor Unit has no modem: it is "online" when the Indoor Unit is
      // online and has an authenticated PLC session to it.
      online: indoorOnline && !!row.plc_session_up,
      serial: row.outdoor_serial, deviceId: row.outdoor_device_id, firmware: row.outdoor_fw, hardware: row.outdoor_hw,
      lastReport: row.outdoor_last_report, lastReportAgeS: outdoorAge, dataSource: row.outdoor_data_source,
    },
    plc: {
      state: row.plc_state, sessionUp: row.plc_session_up === null ? null : !!row.plc_session_up,
      mainsTxEnabled: row.plc_mains_tx === null ? null : !!row.plc_mains_tx,
      pairId: row.pair_id, paired: row.pair_commissioned === null ? null : !!row.pair_commissioned,
      sessions: row.plc_sessions, losses: row.plc_losses, lastRxS: row.plc_last_rx_s,
    },
    gsm: {
      state: row.gsm_state, registered: row.creg === 1 || row.creg === 5, roaming: row.creg === 5,
      simState: row.sim_state, iccid: row.iccid, imei: row.imei, operator: row.operator_name,
      csq: row.csq, signalDbm: row.csq !== null && row.csq <= 31 ? -113 + 2 * row.csq : null,
      gprs: row.gprs === null ? null : !!row.gprs, simPhone: row.sim_phone,
    },
    credit: {
      kwh: row.credit_kwh === null ? null : Number(row.credit_kwh), valid: !!row.credit_valid, ageS: row.credit_age_s,
    },
    metering: {
      loadOn: row.load_on === null ? null : !!row.load_on, meterState: row.meter_state, prepaidState: row.prepaid_state,
      voltage: row.voltage === null ? null : Number(row.voltage), currentA: row.current_a === null ? null : Number(row.current_a),
      powerW: row.power_w === null ? null : Number(row.power_w), energyKwh: row.energy_kwh === null ? null : Number(row.energy_kwh),
    },
    geyser: geyserFrom(row.last_report_json),
    lastToken: row.last_token_result ? { result: row.last_token_result, channel: row.last_token_channel, at: row.last_token_at } : null,
  };
}

async function getDetail(drn) {
  const row = (await q('SELECT * FROM MeterSplitStatus WHERE DRN = ?', [drn]))[0];
  if (!row) return null;
  const prov = await q('SELECT DRN, CONCAT_WS(\' \', Name, Surname) AS customerName, City, SIMNumber FROM MeterProfileReal WHERE DRN = ?', [drn]);
  const v = view(row, prov.length > 0);
  v.customerName = prov.length ? prov[0].customerName : null;
  v.area = prov.length ? prov[0].City : null;
  return v;
}

// Customer-facing subset: no serials, keys, ICCID/IMEI or commissioning data.
// Geyser for the customer: state as last reported by the Indoor Unit and, when
// a transition was seen, since when it has been in that state. since is null
// when no transition was recorded (never guessed from the report time).
async function geyserSummary(drn, g) {
  if (!g || g.on === null) return null;
  let since = null;
  try {
    const ev = (await q("SELECT detail, created_at FROM MeterSplitEvents WHERE DRN = ? AND event_type = 'geyser' ORDER BY id DESC LIMIT 1", [drn]))[0];
    if (ev && ev.detail === 'Geyser ' + (g.on ? 'ON' : 'OFF')) since = ev.created_at;
  } catch (e) { console.error('[split-meter] geyser since:', e.message); }
  return { on: g.on, controlled: g.controlled, since: since };
}

// The geyser of a split meter in the shape of a MeterLoadControl row, from its last
// status report (split meters do not write the MQTT state tables). null for any
// other meter, or when the Indoor Unit did not report the geyser.
//   geyser_state    relay ON (commanded AND the output is live)
//   geyser_control  commanded state
//   geyser_live     1 = relay output enabled, 0 = DRY-RUN (commanded only), null = firmware before IN-2.9.9
//   state_since     time of the last recorded switch into the current state, or null (never guessed)
async function splitGeyserRow(drn) {
  let row;
  try { row = (await q('SELECT meter_class, last_report_json, indoor_last_seen FROM MeterSplitStatus WHERE DRN = ?', [drn]))[0]; }
  catch (e) { if (e.code !== 'ER_NO_SUCH_TABLE') console.error('[split-meter] geyser row:', e.message); return null; }
  if (!row || row.meter_class !== 'SPLIT') return null;
  const g = geyserFrom(row.last_report_json);
  if (!g || g.on === null) return null;
  let raw = {};
  try { raw = (JSON.parse(row.last_report_json) || {}).geyser || {}; } catch (e) { raw = {}; }
  const sum = await geyserSummary(drn, g);
  const n = (v) => (v === undefined || v === null ? null : (Number(v) ? 1 : 0));
  return {
    DRN: drn, meterClass: 'SPLIT',
    geyser_state: g.on ? 1 : 0, geyser_control: g.controlled ? 1 : 0,
    geyser_live: n(raw.live), geyser_mode: raw.m ? String(raw.m).toLowerCase() : null, timer_active: n(raw.t),
    date_time: row.indoor_last_seen, state_since: sum ? sum.since : null,
  };
}

// The app's "Current Load" for a split meter: the Outdoor Unit's own measurement
// as last relayed by the Indoor Unit over PLC. MeteringPower is never written for
// split meters (no reactive power, temperature or frequency), so without this the
// app always showed "--". Only real values: reactive/apparent power, temperature
// and frequency are left out rather than filled with zeros, and nothing is
// returned when the last report carried no PLC measurement.
async function splitPowerRow(drn) {
  let row;
  try { row = (await q('SELECT meter_class, outdoor_data_source, outdoor_last_report, voltage, current_a, power_w FROM MeterSplitStatus WHERE DRN = ?', [drn]))[0]; }
  catch (e) { if (e.code !== 'ER_NO_SUCH_TABLE') console.error('[split-meter] power row:', e.message); return null; }
  if (!row || row.meter_class !== 'SPLIT') return null;
  if (row.outdoor_data_source !== 'PLC' || row.power_w === null || row.power_w === undefined) return { DRN: drn, meterClass: 'SPLIT', none: true };
  const at = row.outdoor_last_report ? new Date(row.outdoor_last_report) : null;
  // older than the app's 31-min "online" rule: not a current load
  if (!at || Date.now() - at.getTime() > 31 * 60 * 1000) return { DRN: drn, meterClass: 'SPLIT', none: true };
  return {
    DRN: drn, meterClass: 'SPLIT', source: 'PLC',
    voltage: row.voltage === null ? null : Number(row.voltage),
    current: row.current_a === null ? null : Number(row.current_a),
    active_power: Number(row.power_w),
    date_time: at, record_time: at ? Math.floor(at.getTime() / 1000) : null,
  };
}

async function getSummary(drn) {
  const row = (await q('SELECT * FROM MeterSplitStatus WHERE DRN = ?', [drn]))[0];
  if (!row) return { drn: drn, meterClass: 'STANDARD' };
  const v = view(row);
  return {
    drn: drn,
    meterClass: v.meterClass,
    lastCommunication: v.lastCommunication,
    lastCommunicationAgeS: v.lastCommunicationAgeS,
    connectivity: { status: v.connectivity.status, label: v.connectivity.label },
    indoorOnline: v.indoor.online,
    outdoorLinked: v.outdoor.online,
    gsmRegistered: v.gsm.registered,
    signalDbm: v.gsm.signalDbm,
    credit: v.credit,
    loadOn: v.metering.loadOn,
    powerW: v.metering.powerW,
    geyser: await geyserSummary(drn, v.geyser),
    lastToken: v.lastToken ? { result: v.lastToken.result, channel: v.lastToken.channel, at: v.lastToken.at } : null,
  };
}

async function list() {
  const rows = await q('SELECT s.*, (p.DRN IS NOT NULL) AS provisioned FROM MeterSplitStatus s LEFT JOIN MeterProfileReal p ON p.DRN = s.DRN ORDER BY s.DRN');
  return rows.map((r) => view(r, r.provisioned));
}

// Map markers for split meters: the location the technician registered
// (MeterLocationInfoTable) joined with unit identities and connectivity.
// Coordinates are never invented: a meter without a valid fix is returned with
// location null and missing: ['coordinates'] so the UI can ask for them.
function coord(v, lim) {
  const n = parseFloat(v);
  return Number.isFinite(n) && Math.abs(n) <= lim ? n : null;
}
async function mapMarkers() {
  const rows = await q('SELECT s.*, l.Lat AS loc_lat, l.Longitude AS loc_lng, l.Suburb AS loc_suburb, l.LocationName AS loc_name, ' +
    '(p.DRN IS NOT NULL) AS provisioned, p.StreetName AS street ' +
    'FROM MeterSplitStatus s LEFT JOIN MeterLocationInfoTable l ON l.DRN = s.DRN LEFT JOIN MeterProfileReal p ON p.DRN = s.DRN ' +
    "WHERE s.meter_class = 'SPLIT' ORDER BY s.DRN");
  return rows.map((r) => {
    const lat = coord(r.loc_lat, 90), lng = coord(r.loc_lng, 180);
    const ok = lat !== null && lng !== null && !(lat === 0 && lng === 0);
    const v = view(r, r.provisioned);
    return {
      drn: r.DRN, meterClass: r.meter_class, provisioned: !!Number(r.provisioned),
      location: ok ? { lat: lat, lng: lng, suburb: r.loc_suburb || null, area: r.loc_name || null, street: r.street || null } : null,
      missing: ok ? [] : ['coordinates'],
      indoor: { serial: v.indoor.serial, deviceId: v.indoor.deviceId, firmware: v.indoor.firmware },
      outdoor: { serial: v.outdoor.serial, deviceId: v.outdoor.deviceId, firmware: v.outdoor.firmware },
      plc: { pairId: v.plc.pairId, sessionUp: v.plc.sessionUp },
      gsm: { registered: v.gsm.registered, gprs: v.gsm.gprs, signalDbm: v.gsm.signalDbm },
      identityVerified: v.identityVerified,
      connectivity: v.connectivity,
      lastCommunication: v.lastCommunication,
    };
  });
}

// Network Map rows (MeterLocationInfoTable + state): mark split meters and
// give them telemetry-based status. Status '1' only when ONLINE (reports
// arriving and the PLC link up); relay states come from the Indoor Unit's
// report because split meters do not write the MQTT state tables.
async function decorateMapRows(rows) {
  if (!Array.isArray(rows) || !rows.length) return rows;
  let split = [];
  try {
    split = await q("SELECT * FROM MeterSplitStatus WHERE meter_class = 'SPLIT'");
  } catch (e) {
    if (e.code !== 'ER_NO_SUCH_TABLE') console.error('[split-meter] map rows:', e.message);
    return rows;
  }
  const byDrn = {};
  for (const s of split) byDrn[s.DRN] = s;
  return rows.map((r) => {
    const s = byDrn[String(r.DRN)];
    if (!s) return r;
    const c = connectivity(s);
    const g = geyserFrom(s.last_report_json);
    return Object.assign({}, r, {
      meterClass: 'SPLIT', connectivity: c,
      Status: c.status === 'ONLINE' ? '1' : '0',
      mains_state: s.load_on === null ? r.mains_state : String(s.load_on ? 1 : 0),
      geyser_state: g && g.on !== null ? String(g.on ? 1 : 0) : r.geyser_state,
      split: { indoorDeviceId: s.indoor_device_id, indoorFw: s.indoor_fw, outdoorDeviceId: s.outdoor_device_id,
        outdoorFw: s.outdoor_fw, pairId: s.pair_id, plcUp: !!s.plc_session_up, identityVerified: !!s.identity_verified },
    });
  });
}

async function events(drn, limit) {
  const n = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 500);
  return q('SELECT id, event_type AS type, detail, source, created_at AS at FROM MeterSplitEvents WHERE DRN = ? ORDER BY id DESC LIMIT ' + n, [drn]);
}

async function classify(drn, meterClass, actor) {
  if (!DRN_RE.test(String(drn))) throw badRequest('DRN must be 13 digits');
  if (!CLASSES.includes(meterClass)) throw badRequest('meterClass must be SPLIT or STANDARD');
  await q('INSERT INTO MeterSplitStatus (DRN, meter_class, classified_by, classified_at) VALUES (?, ?, ?, NOW()) ' +
    'ON DUPLICATE KEY UPDATE meter_class = VALUES(meter_class), classified_by = VALUES(classified_by), classified_at = NOW()',
  [drn, meterClass, actor]);
  await q("INSERT INTO MeterSplitEvents (DRN, event_type, detail, source) VALUES (?, 'classification', ?, 'staff')",
    [drn, 'classified ' + meterClass + ' by ' + actor]);
  return getDetail(drn);
}

// List endpoints: add meterClass/provisioned to each row (absent = STANDARD)
// and append split meters that report but are not commissioned in
// MeterProfileReal (built by makeRow(drn, meterClass)), so they can be found.
async function decorateList(data, makeRow) {
  let split = [];
  try {
    split = await q('SELECT s.*, (p.DRN IS NOT NULL) AS provisioned FROM MeterSplitStatus s LEFT JOIN MeterProfileReal p ON p.DRN = s.DRN');
  } catch (e) {
    if (e.code !== 'ER_NO_SUCH_TABLE') console.error('[split-meter] list lookup:', e.message);
  }
  const byDrn = {};
  for (const s of split) byDrn[s.DRN] = s;
  for (const m of data) {
    const s = byDrn[String(m.drn)];
    m.meterClass = s ? s.meter_class : 'STANDARD';
    // Split meters: status comes from telemetry age, not from the relay state.
    if (s && s.meter_class === 'SPLIT') { m.connectivity = connectivity(s); m.status = m.connectivity.label; }
    m.provisioned = true;
  }
  for (const s of split) if (!Number(s.provisioned)) {
    const c = connectivity(s);
    data.push(Object.assign(makeRow(s.DRN, s.meter_class), { meterClass: s.meter_class, provisioned: false, connectivity: c, status: c.label }));
  }
  return data;
}

// meter class per DRN for list endpoints (absent = STANDARD)
async function classMap(drns) {
  if (!drns || !drns.length) return {};
  const rows = await q('SELECT DRN, meter_class FROM MeterSplitStatus WHERE DRN IN (?)', [drns]);
  const m = {};
  for (const r of rows) m[r.DRN] = r.meter_class;
  return m;
}

module.exports = { splitGeyserRow, splitPowerRow, ingestReport, getDetail, getSummary, list, events, classify, classMap, decorateList, normalise, view, connectivity, mapMarkers, decorateMapRows, DRN_RE, INDOOR_ONLINE_S,
  _resetRateLimit: () => lastIngest.clear() };
