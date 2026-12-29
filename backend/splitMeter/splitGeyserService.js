// Geyser commands for split meters.
//
// The app's geyser routes (routes/geyserControlRoutes.js) record every command in
// MeterHeaterControlTable / GeyserConfig / GeyserSchedules and publish it over MQTT.
// Standard meters subscribe to gx/{DRN}/cmd; the split meter's Indoor Unit has no
// MQTT client (SIM800C GPRS, plain HTTP), so it polls POST /meterSplitStatus/Cmd/{DRN}
// and gets the same commands from here:
//
//   gc  {id, on}            the customer's latest manual ON/OFF, if not yet applied
//   gm  {v, m, rem, s}      mode, timer and schedules saved in the app, with a version;
//                           the meter applies it only when v changes
//
// The meter acknowledges with {"ack": <last gc id applied>, "gv": <gm version applied>}.
// What the relay actually did is only taken from the meter's own status report.
const db = require('../config/db');

const COMMAND_TTL_MIN = 15;       // an ON/OFF older than this is never sent (the customer has moved on)

function q(sql, params) {
  return new Promise((resolve, reject) => db.query(sql, params || [], (e, r) => (e ? reject(e) : resolve(r))));
}

// 32-bit FNV-1a, never 0 (0 means "nothing applied" on the meter)
function version(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h || 1;
}

// app day order [Mon..Sun] -> Indoor mask bit0 = Sunday .. bit6 = Saturday
function dayMask(days) {
  const d = Array.isArray(days) ? days : (typeof days === 'string' ? JSON.parse(days) : []);
  let m = 0;
  for (let i = 0; i < 7; i++) if (Number(d[i]) === 1) m |= 1 << ((i + 1) % 7);
  return m;
}

async function pendingManual(drn, mode) {
  const rows = await q(
    "SELECT id, state, date_time FROM MeterHeaterControlTable WHERE DRN = ? AND processed = '0' ORDER BY id DESC LIMIT 20", [drn]);
  if (!rows.length) return null;
  const latest = rows[0];
  const fresh = Date.now() - new Date(latest.date_time).getTime() <= COMMAND_TTL_MIN * 60000;
  // superseded or stale commands are closed so they can never be replayed later
  const close = rows.filter((r) => r !== latest || !fresh || mode !== 'manual').map((r) => r.id);
  if (close.length) await q("UPDATE MeterHeaterControlTable SET processed = '2', date_time = date_time WHERE DRN = ? AND processed = '0' AND id IN (?)", [drn, close]);
  if (!fresh || mode !== 'manual') return null;
  return { id: latest.id, on: String(latest.state) === '1' ? 1 : 0 };
}

async function settings(drn, cfg) {
  if (!cfg) return null;
  const out = { m: cfg.mode };
  let key = cfg.mode;
  if (cfg.mode === 'timer') {
    let rem = 0;
    if (Number(cfg.timer_active) === 1 && cfg.timer_started_at) {
      const dur = (Number(cfg.timer_hours) * 60 + Number(cfg.timer_minutes)) * 60;
      rem = Math.max(0, Math.round(dur - (Date.now() - new Date(cfg.timer_started_at).getTime()) / 1000));
    }
    out.rem = rem;
    key += '|' + cfg.timer_active + '|' + (cfg.timer_started_at ? new Date(cfg.timer_started_at).getTime() : 0) + '|' + cfg.timer_hours + ':' + cfg.timer_minutes;
  } else if (cfg.mode === 'schedule') {
    const s = await q(
      'SELECT id, start_hour, start_minute, end_hour, end_minute, days FROM GeyserSchedules WHERE DRN = ? AND is_active = 1 ORDER BY start_hour, start_minute LIMIT 5', [drn]);
    out.s = s.map((r) => dayMask(r.days) + ',' + (r.start_hour * 60 + r.start_minute) + ',' + (r.end_hour * 60 + r.end_minute)).join(';');
    key += '|' + out.s;
  }
  out.v = version(key);
  return { v: out.v, m: out.m, ...(out.rem !== undefined ? { rem: out.rem } : {}), ...(out.s !== undefined ? { s: out.s } : {}) };
}

// What to send to the meter now. Nothing at all for a meter whose geyser was never set in the app.
async function forMeter(drn) {
  const cfg = (await q('SELECT * FROM GeyserConfig WHERE DRN = ?', [drn]))[0];
  if (!cfg) return {};
  const out = {};
  const gm = await settings(drn, cfg);
  if (gm) out.gm = gm;
  const gc = await pendingManual(drn, cfg.mode);
  if (gc) out.gc = gc;
  return out;
}

async function acknowledge(drn, body) {
  const ack = parseInt(body && body.ack, 10);
  if (ack > 0) {
    const r = await q("UPDATE MeterHeaterControlTable SET processed = '1', date_time = date_time WHERE DRN = ? AND id = ? AND processed = '0'", [drn, ack]);
    if (r && r.affectedRows) {
      const g = (body && body.gey) || {};
      await q("INSERT INTO MeterSplitEvents (DRN, event_type, detail, source) VALUES (?, 'command', ?, 'meter')",
        [drn, 'Geyser command ' + ack + ' applied by the meter' + (Number(g.live) === 1 ? '' : ' (relay in DRY-RUN: not switched)')]);
    }
  }
}

module.exports = { forMeter, acknowledge, dayMask, version, COMMAND_TTL_MIN };
