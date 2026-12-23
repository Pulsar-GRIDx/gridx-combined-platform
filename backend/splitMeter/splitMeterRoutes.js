// Split-meter routes.
//
//   hardware (Indoor Unit over GPRS, meter token as for every */MeterLog route)
//     POST /meterSplitStatus/MeterLog/:id          report (docs/split-meter-api.md)
//
//   platform (/cb, authenticateToken)
//     GET  /cb/split-meter                         staff: all split meters
//     GET  /cb/split-meter/:drn                    staff: Indoor/Outdoor/PLC/GSM detail
//     GET  /cb/split-meter/:drn/events             staff: communication log
//     POST /cb/split-meter/:drn/classification     staff: { meterClass: SPLIT|STANDARD }
//     GET  /cb/split-meter/:drn/summary            customer (own meter, allow-listed) and staff
//
// Customer tokens reach only /summary: middleware/meterOwnership.js refuses
// every route that is not on its allow-list and checks the meter is theirs.
const express = require('express');
const svc = require('./splitMeterService');
const authMeter = require('../hardware/middleware/meterAuth');
const tokens = require('../middleware/tokens');

const models = {
  power: require('../hardware/models/meterPowerModel'),
  energy: require('../hardware/models/meterEnergyModel'),
  load: require('../hardware/models/meterLoadControlModel'),
  cell: require('../hardware/models/meterCellNetworkModel'),
};

function fail(res, e) {
  if (e.status) return res.status(e.status).json({ error: e.message });
  console.error('[split-meter]', e.message);
  return res.status(500).json({ error: 'split-meter service error' });
}

// ── hardware ────────────────────────────────────────────────────────────────
const hardware = express.Router();
hardware.post('/MeterLog/:id', authMeter, async (req, res) => {
  try {
    const r = await svc.ingestReport(String(req.params.id), req.body, req.meterAuth === true, models);
    res.json({ ok: 1, t: Math.floor(Date.now() / 1000), verified: req.meterAuth === true, created: r.created, readings: r.readings.length });
  } catch (e) { fail(res, e); }
});

// ── platform ────────────────────────────────────────────────────────────────
const platform = express.Router();

function staffOnly(req, res, next) {
  // platform users (web admins, Maintenance-app technicians) only
  if (tokens.kind(req.user || {}) !== 'admin') return res.status(403).json({ error: 'staff only' });
  next();
}
function drnOk(req, res, next) {
  if (!svc.DRN_RE.test(req.params.drn)) return res.status(400).json({ error: 'DRN must be 13 digits' });
  next();
}

platform.get('/', staffOnly, async (req, res) => {
  try { res.json({ success: true, data: await svc.list() }); } catch (e) { fail(res, e); }
});
platform.get('/map', staffOnly, async (req, res) => {
  try { res.json({ success: true, data: await svc.mapMarkers() }); } catch (e) { fail(res, e); }
});
platform.get('/:drn/summary', drnOk, async (req, res) => {
  try { res.json({ success: true, data: await svc.getSummary(req.params.drn) }); } catch (e) { fail(res, e); }
});
platform.get('/:drn/events', drnOk, staffOnly, async (req, res) => {
  try { res.json({ success: true, data: await svc.events(req.params.drn, req.query.limit) }); } catch (e) { fail(res, e); }
});
platform.get('/:drn', drnOk, staffOnly, async (req, res) => {
  try {
    const d = await svc.getDetail(req.params.drn);
    if (!d) return res.status(404).json({ error: 'no split-meter record for this DRN', meterClass: 'STANDARD' });
    res.json({ success: true, data: d });
  } catch (e) { fail(res, e); }
});
platform.post('/:drn/classification', drnOk, staffOnly, async (req, res) => {
  try {
    const u = req.user || {};
    const actor = String(u.Email || u.email || (u.Admin_ID ? 'admin:' + u.Admin_ID : 'staff')).slice(0, 100);
    res.json({ success: true, data: await svc.classify(req.params.drn, String((req.body && req.body.meterClass) || ''), actor) });
  } catch (e) { fail(res, e); }
});

module.exports = { hardware, platform };
