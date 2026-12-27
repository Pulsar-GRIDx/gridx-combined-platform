/**
 * Smart geyser reminders for customers whose geyser is in MANUAL mode (a
 * geyser on a timer or a schedule already switches itself off, so it is left
 * alone). Every few minutes, for each meter linked to a customer account:
 *
 *   low_credit     geyser ON and credit below LOW_KWH: "turn it off to make
 *                  your units last?" (with a run-out estimate only when a
 *                  current power reading exists); a second, stronger one
 *                  below CRITICAL_KWH.
 *   hot_water      geyser ON continuously for HOT_MIN: "your water is
 *                  probably hot, turn it off?"
 *   still_on       still ON after STILL_ON_MIN.
 *   bedtime        still ON in manual mode at BEDTIME_HOUR: "turn off until
 *                  the morning?"
 *   auto_off       split meters: the Indoor Unit itself switched the geyser
 *                  OFF because credit fell below its cut-off (IN-2.9.7,
 *                  default 2 kWh) and reported a 'geyser_auto_off' event:
 *                  tell the customer why (category geyser_auto_off).
 *   standard meters: the same 2 kWh cut-off runs HERE (their geyser is
 *                  switched over MQTT): geyser ON, current credit below
 *                  CUTOFF_KWH -> the same OFF command the app's button sends
 *                  (MeterHeaterControlTable + GeyserConfig + MQTT), recorded
 *                  as user 'gridx-auto', and the customer is told why. A
 *                  customer's own ON command after the cut-off is respected
 *                  for OVERRIDE_MS; at most one cut-off per CUT_GAP_MS.
 *
 * Notifications go into the existing per-user inbox (UserNotifications, see
 * userNotificationService) with category 'geyser_state' and meta
 * { drn, state: 1, kind }, so the app shows them with its TURN OFF action.
 *
 * Honesty rules: the geyser state must be current (reported within
 * FRESH_MS); "on since" comes only from a recorded switch (split meters:
 * MeterSplitEvents 'geyser'; standard meters: the MeterLoadControl
 * telemetry), never guessed, so the duration reminders do not fire when it
 * is unknown. Nothing here switches the geyser: the customer decides.
 *
 * Idempotent: each reminder's source_event_id is derived from the meter, the
 * ON episode (or the date) and the rule, so a reminder is sent once.
 */
const db = require('../config/db');
const userNotifications = require('./userNotificationService');

const LOW_KWH = 10;
const CRITICAL_KWH = 5;
const HOT_MIN = 90;
const STILL_ON_MIN = 180;
const BEDTIME_HOUR = 22;          // 22:00-22:59 local time
const BEDTIME_MIN_ON = 15;        // ignore a geyser switched on moments ago
const FRESH_MS = 31 * 60 * 1000;  // same "online" rule as the split-meter status
const INTERVAL_MS = 5 * 60 * 1000;
const CUTOFF_KWH = 2;                      // same default as the split meter firmware (IN-2.9.7)
const CREDIT_FRESH_MS = 60 * 60 * 1000;    // the cut-off acts only on a credit reading this recent
const CUT_GAP_MS = 30 * 60 * 1000;
const OVERRIDE_MS = 12 * 3600 * 1000;
const AUTO_USER = 'gridx-auto';

function q(sql, params) {
  return new Promise((resolve, reject) => db.query(sql, params || [], (e, r) => (e ? reject(e) : resolve(r || []))));
}

function fmtDuration(min) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  if (h === 0) return m + ' min';
  return m === 0 ? h + ' h' : h + ' h ' + m + ' min';
}
function fmtKwh(k) { return (Math.abs(k) < 100 ? k.toFixed(1) : String(Math.round(k))) + ' kWh'; }
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

/**
 * Pure decision: which reminders are due for one meter right now.
 * s = { drn, geyserOn, stateAtMs, onSinceMs|null, mode, creditKwh|null, powerW|null, name }
 * Returns [{ kind, title, body, sourceEventId, meta }].
 */
function decide(s, now) {
  const out = [];
  if (!s || !s.geyserOn) return out;
  if (!s.stateAtMs || now.getTime() - s.stateAtMs > FRESH_MS) return out;     // not current: say nothing
  if (s.mode && s.mode !== 'manual') return out;                               // timer/schedule switch it off themselves
  const t = now.getTime();
  const onSince = s.onSinceMs && s.onSinceMs <= t ? s.onSinceMs : null;
  const onMin = onSince ? (t - onSince) / 60000 : null;
  const episode = onSince ? String(Math.floor(onSince / 1000)) : 'd' + ymd(now);   // per ON episode, else per day
  const meta = (kind, extra) => Object.assign({ drn: s.drn, state: 1, kind: kind }, extra || {});
  const where = s.name ? ' at ' + s.name : '';

  if (typeof s.creditKwh === 'number' && isFinite(s.creditKwh) && s.creditKwh < LOW_KWH) {
    const critical = s.creditKwh < CRITICAL_KWH;
    let est = '';
    if (typeof s.powerW === 'number' && s.powerW > 300 && s.creditKwh > 0) {
      const hours = s.creditKwh / (s.powerW / 1000);
      est = ' At the current load (' + (s.powerW / 1000).toFixed(1) + ' kW) that lasts about ' + fmtDuration(hours * 60) + '.';
    }
    out.push({
      kind: critical ? 'low_credit_critical' : 'low_credit',
      title: critical ? 'Credit nearly out, geyser is on' : 'Low credit, geyser is on',
      body: 'Your geyser' + where + ' is on and only ' + fmtKwh(s.creditKwh) + ' is left.' + est +
        ' Turn the geyser off to make your units last?',
      sourceEventId: 'geyser_nudge:' + (critical ? 'credit_critical' : 'credit_low') + ':' + s.drn + ':' + episode,
      meta: meta(critical ? 'low_credit_critical' : 'low_credit', { creditKwh: Math.round(s.creditKwh * 100) / 100 }),
    });
  }

  if (onMin !== null && onMin >= HOT_MIN && onMin < STILL_ON_MIN) {
    out.push({
      kind: 'hot_water',
      title: 'Your water is probably hot',
      body: 'The geyser' + where + ' has been on for ' + fmtDuration(onMin) + '. Turn it off now to save units?',
      sourceEventId: 'geyser_nudge:hot:' + s.drn + ':' + episode,
      meta: meta('hot_water', { onMinutes: Math.round(onMin) }),
    });
  }
  if (onMin !== null && onMin >= STILL_ON_MIN) {
    out.push({
      kind: 'still_on',
      title: 'Geyser still on',
      body: 'The geyser' + where + ' has been on for ' + fmtDuration(onMin) + ' without a break. Turn it off?',
      sourceEventId: 'geyser_nudge:still_on:' + s.drn + ':' + episode,
      meta: meta('still_on', { onMinutes: Math.round(onMin) }),
    });
  }

  if (now.getHours() === BEDTIME_HOUR && (onMin === null || onMin >= BEDTIME_MIN_ON)) {
    out.push({
      kind: 'bedtime',
      title: 'Geyser on at bedtime',
      body: 'The geyser' + where + ' is still on. Turn it off until the morning? Water stays warm overnight in the tank.',
      sourceEventId: 'geyser_nudge:bedtime:' + s.drn + ':' + ymd(now),
      meta: meta('bedtime'),
    });
  }
  return out;
}

// ── gathering the real state ───────────────────────────────────────────────

async function splitState(drn) {
  const row = (await q("SELECT last_report_json, indoor_last_seen, credit_kwh, credit_valid, power_w, plc_session_up, outdoor_last_report FROM MeterSplitStatus WHERE DRN = ? AND meter_class = 'SPLIT'", [drn]))[0];
  if (!row) return null;
  let g = null;
  try { g = (JSON.parse(row.last_report_json || '{}') || {}).geyser || null; } catch (e) { g = null; }
  if (!g || g.on === undefined || g.on === null) return { drn, geyserOn: false };
  const seen = row.indoor_last_seen ? new Date(row.indoor_last_seen).getTime() : 0;
  const ev = (await q("SELECT detail, created_at FROM MeterSplitEvents WHERE DRN = ? AND event_type = 'geyser' ORDER BY id DESC LIMIT 1", [drn]))[0];
  const on = !!Number(g.on);
  const outdoorFresh = !!row.plc_session_up && row.outdoor_last_report && Date.now() - new Date(row.outdoor_last_report).getTime() <= FRESH_MS;
  return {
    drn, geyserOn: on, stateAtMs: seen,
    onSinceMs: on && ev && ev.detail === 'Geyser ON' ? new Date(ev.created_at).getTime() : null,
    creditKwh: row.credit_valid && row.credit_kwh !== null ? Number(row.credit_kwh) : null,
    powerW: outdoorFresh && row.power_w !== null ? Number(row.power_w) : null,
  };
}

async function standardState(drn) {
  const last = (await q('SELECT geyser_state, date_time FROM MeterLoadControl WHERE DRN = ? ORDER BY date_time DESC LIMIT 1', [drn]))[0];
  if (!last) return null;
  const on = String(last.geyser_state) === '1';
  const st = { drn, standard: true, geyserOn: on, stateAtMs: new Date(last.date_time).getTime(), onSinceMs: null, creditKwh: null, powerW: null };
  if (!on) return st;
  // on since: first ON report after the last OFF one, within the last 2 days (else unknown)
  const off = (await q("SELECT MAX(date_time) AS t FROM MeterLoadControl WHERE DRN = ? AND geyser_state <> '1' AND date_time > NOW() - INTERVAL 2 DAY", [drn]))[0];
  if (off && off.t) {
    const first = (await q('SELECT MIN(date_time) AS t FROM MeterLoadControl WHERE DRN = ? AND date_time > ?', [drn, off.t]))[0];
    if (first && first.t) st.onSinceMs = new Date(first.t).getTime();
  }
  const e = (await q('SELECT units, date_time FROM MeterCumulativeEnergyUsage WHERE DRN = ? ORDER BY date_time DESC LIMIT 1', [drn]))[0];
  if (e && e.units !== null && Date.now() - new Date(e.date_time).getTime() <= 24 * 3600 * 1000) {
    st.creditKwh = Number(e.units);
    st.creditAtMs = new Date(e.date_time).getTime();
  }
  const p = (await q('SELECT active_power, date_time FROM MeteringPower WHERE DRN = ? ORDER BY date_time DESC LIMIT 1', [drn]))[0];
  if (p && p.active_power !== null && Date.now() - new Date(p.date_time).getTime() <= FRESH_MS) st.powerW = Number(p.active_power);
  return st;
}

async function meterState(drn) {
  const s = (await splitState(drn)) || (await standardState(drn));
  if (!s) return null;
  const cfg = (await q('SELECT mode FROM GeyserConfig WHERE DRN = ?', [drn]).catch(() => []))[0];
  s.mode = cfg && cfg.mode ? cfg.mode : 'manual';
  return s;
}

/** Customer message for an Indoor Unit 'geyser_auto_off' event (pure, tested). */
function autoOffNotice(drn, ev) {
  const m = /credit ([\d.]+) kWh below ([\d.]+) kWh/.exec(ev.detail || '');
  const left = m ? ' (' + Number(m[1]).toFixed(1) + ' kWh left)' : '';
  const below = m ? Number(m[2]).toFixed(1) + ' kWh' : 'the low-credit level';
  return {
    title: 'Geyser switched off to save your units',
    body: 'Your credit dropped below ' + below + left + ', so the meter turned the geyser off to keep your lights and fridge ' +
      'running. Top up to use the geyser again, or switch it on yourself on the meter or in the app.',
    sourceEventId: 'geyser_auto_off:' + drn + ':' + ev.id,
    meta: { drn: drn, kind: 'auto_off', eventId: ev.id },
  };
}

// Recent cut-offs reported by Indoor Units (MeterSplitEvents); each event notified once.
async function autoOffEvents(drns) {
  if (!drns.length) return [];
  return q("SELECT id, DRN, detail FROM MeterSplitEvents WHERE event_type = 'geyser_auto_off' AND created_at > NOW() - INTERVAL 1 HOUR AND DRN IN (" +
    drns.map(() => '?').join(',') + ')', drns).catch(() => []);
}

/**
 * Pure decision for the standard-meter cut-off.
 * s = { geyserOn, stateAtMs, creditKwh, creditAtMs, lastCutAtMs, lastUserOnAtMs }
 * Returns { cut: bool, why: string }.
 */
function decideCutoff(s, now) {
  const t = now.getTime();
  if (!s || !s.geyserOn) return { cut: false, why: 'geyser off' };
  if (!s.stateAtMs || t - s.stateAtMs > FRESH_MS) return { cut: false, why: 'geyser state not current' };
  if (typeof s.creditKwh !== 'number' || !isFinite(s.creditKwh) || !s.creditAtMs || t - s.creditAtMs > CREDIT_FRESH_MS)
    return { cut: false, why: 'credit not current' };
  if (s.creditKwh >= CUTOFF_KWH) return { cut: false, why: 'credit above cut-off' };
  if (s.lastCutAtMs && t - s.lastCutAtMs < CUT_GAP_MS) return { cut: false, why: 'cut off recently' };
  if (s.lastUserOnAtMs && t - s.lastUserOnAtMs < OVERRIDE_MS && (!s.lastCutAtMs || s.lastUserOnAtMs > s.lastCutAtMs))
    return { cut: false, why: 'customer switched it on after the cut-off' };
  return { cut: true, why: 'credit ' + s.creditKwh.toFixed(2) + ' kWh below ' + CUTOFF_KWH.toFixed(1) + ' kWh' };
}

async function cutoffStandard(drn, st, now) {
  const cmds = await q("SELECT user, state, date_time FROM MeterHeaterControlTable WHERE DRN = ? AND date_time > NOW() - INTERVAL 1 DAY ORDER BY id DESC LIMIT 20", [drn]);
  const lastCut = cmds.find((c) => c.user === AUTO_USER && String(c.state) === '0');
  const lastOn = cmds.find((c) => c.user !== AUTO_USER && String(c.state) === '1');
  const d = decideCutoff(Object.assign({}, st, {
    lastCutAtMs: lastCut ? new Date(lastCut.date_time).getTime() : null,
    lastUserOnAtMs: lastOn ? new Date(lastOn.date_time).getTime() : null,
  }), now);
  if (!d.cut) return 0;
  const ins = await q("INSERT INTO MeterHeaterControlTable (DRN, user, state, processed, reason, Source) VALUES (?, ?, 0, 0, 'low credit auto OFF', 'server')", [drn, AUTO_USER]);
  await q('UPDATE GeyserConfig SET geyser_state = 0, timer_active = 0 WHERE DRN = ?', [drn]).catch(() => {});
  try {
    require('./mqttHandler').publishCommand(drn, { type: 'geyser_control', action: 'off', gc: 0 });   // same command as the app's OFF button
  } catch (e) {
    console.error('[geyser-cutoff] %s MQTT publish failed: %s', drn, e.message);
  }
  console.log('[geyser-cutoff] %s geyser OFF: %s', drn, d.why);
  const n = autoOffNotice(drn, { id: 's' + ins.insertId, detail: d.why });
  const r = await userNotifications.notifyMeterOwners(drn, { category: 'geyser_auto_off', title: n.title, body: n.body, sourceEventId: n.sourceEventId, meta: n.meta });
  return r.created;
}

let running = false;
async function runOnce(now) {
  if (running) return { skipped: true };
  running = true;
  let sent = 0, checked = 0;
  try {
    const drns = await q("SELECT DISTINCT DRN FROM CustomerMeters WHERE status = 'active'");
    for (const { DRN } of drns) {
      try {
        const s = await meterState(DRN);
        checked++;
        if (s && s.standard) sent += await cutoffStandard(DRN, s, now || new Date());
        for (const n of decide(s, now || new Date())) {
          const r = await userNotifications.notifyMeterOwners(DRN, { category: 'geyser_state', title: n.title, body: n.body, sourceEventId: n.sourceEventId, meta: n.meta });
          sent += r.created;
        }
      } catch (e) {
        console.error('[geyser-nudge] %s: %s', DRN, e.message);
      }
    }
    for (const ev of await autoOffEvents(drns.map((d) => d.DRN))) {
      const n = autoOffNotice(ev.DRN, ev);
      const r = await userNotifications.notifyMeterOwners(ev.DRN, { category: 'geyser_auto_off', title: n.title, body: n.body, sourceEventId: n.sourceEventId, meta: n.meta });
      sent += r.created;
    }
  } finally {
    running = false;
  }
  return { checked, sent };
}

let timer = null;
function start() {
  if (timer || process.env.GEYSER_NUDGES === 'off') return;
  timer = setInterval(() => { runOnce().catch((e) => console.error('[geyser-nudge]', e.message)); }, INTERVAL_MS);
  if (timer.unref) timer.unref();
  console.log('[geyser-nudge] reminders every %d min (manual-mode geysers only)', INTERVAL_MS / 60000);
}

module.exports = { decide, decideCutoff, autoOffNotice, runOnce, CUTOFF_KWH, start, LOW_KWH, CRITICAL_KWH, HOT_MIN, STILL_ON_MIN, BEDTIME_HOUR };
