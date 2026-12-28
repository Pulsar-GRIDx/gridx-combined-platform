// Split-meter routes.
//
//   hardware (Indoor Unit over GPRS, meter token as for every */MeterLog route)
//     POST /meterSplitStatus/MeterLog/:id          report (docs/split-meter-api.md); the reply
//                                                  carries a queued firmware update ("ota")
//     POST /meterSplitStatus/Cmd/:id               geyser commands from the app (verified meter only)
//     POST /meterSplitStatus/OtaChunk/:id          4 KB of a firmware image (verified meter only)
//
//   platform (/cb, authenticateToken)
//     GET  /cb/split-meter                         staff: all split meters
//     GET  /cb/split-meter/:drn                    staff: Indoor/Outdoor/PLC/GSM detail
//     GET  /cb/split-meter/:drn/events             staff: communication log
//     POST /cb/split-meter/:drn/classification     staff: { meterClass: SPLIT|STANDARD }
//     GET  /cb/split-meter/:drn/summary            customer (own meter, allow-listed) and staff
//     GET  /cb/split-meter/:drn/ota                staff: versions, eligible releases, update history
//     GET  /cb/split-meter/ota/releases/:id/image  staff: signed image (Maintenance-app pull)
//     POST /cb/split-meter/:drn/ota/jobs           staff: start a tablet (BLE) update { releaseId }
//     POST /cb/split-meter/:drn/ota/jobs/:job/progress  staff: tablet progress / result
//     GET  /cb/split-meter/:drn/ota/jobs/:job/events    staff: job history
//
// Customer tokens reach only /summary: middleware/meterOwnership.js refuses
// every route that is not on its allow-list and checks the meter is theirs.
const express = require('express');
const drnAliases = require('../lib/drnAliases');
const svc = require('./splitMeterService');
const ota = require('./splitOtaService');
const geyserCmd = require('./splitGeyserService');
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
    if (await drnAliases.refuseRetired(res, String(req.params.id), 'split report')) return;   // authorised DRN change
    const r = await svc.ingestReport(String(req.params.id), req.body, req.meterAuth === true, models);
    let offer = null;
    try { offer = await ota.onReport(String(req.params.id), req.body && req.body.ota, req.meterAuth === true); }
    catch (e) { console.error('[split-ota] report:', e.message); }       // an OTA problem never fails the report
    const out = { ok: 1, t: Math.floor(Date.now() / 1000), verified: req.meterAuth === true, created: r.created, readings: r.readings.length };
    if (offer) out.ota = offer;                                           // last key: the meter reads it from a 700-byte buffer
    res.json(out);
  } catch (e) { fail(res, e); }
});
// IN-2.9.9: the Indoor Unit asks for the customer's geyser commands every ~20 s
hardware.post('/Cmd/:id', authMeter, async (req, res) => {
  if (req.meterAuth !== true) return res.status(401).json({ err: 535, error: 'geyser commands only for a verified meter token' });
  try {
    const drn = String(req.params.id);
    if (await drnAliases.refuseRetired(res, drn, 'split command poll')) return;
    await geyserCmd.acknowledge(drn, req.body || {});
    res.json(Object.assign({ ok: 1, t: Math.floor(Date.now() / 1000) }, await geyserCmd.forMeter(drn)));
  } catch (e) { fail(res, e); }
});
hardware.post('/OtaChunk/:id', authMeter, async (req, res) => {
  if (req.meterAuth !== true) return res.status(401).json({ err: 535, error: 'firmware only for a verified meter token' });
  try {
    if (await drnAliases.refuseRetired(res, String(req.params.id), 'split OTA chunk')) return;
    res.json(await ota.chunk(String(req.params.id), req.body));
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
function actorOf(req) {
  const u = req.user || {};
  return String(u.Email || u.email || (u.Admin_ID ? 'admin:' + u.Admin_ID : 'staff')).slice(0, 100);
}
platform.get('/ota/releases/:id/image', staffOnly, async (req, res) => {
  try {
    const { file, release } = await ota.image(Number(req.params.id));
    res.set({ 'Content-Type': 'application/octet-stream', 'X-Gridx-Sha256': release.sha256, 'X-Gridx-Version': release.version });
    res.sendFile(file);
  } catch (e) { fail(res, e); }
});
platform.get('/:drn/ota', drnOk, staffOnly, async (req, res) => {
  try { res.json({ success: true, data: await ota.forMeter(req.params.drn) }); } catch (e) { fail(res, e); }
});
platform.post('/:drn/ota/jobs', drnOk, staffOnly, async (req, res) => {
  try {
    const b = req.body || {};
    res.json({ success: true, data: await ota.startTabletJob(req.params.drn, Number(b.releaseId), actorOf(req), b.installed ? String(b.installed).slice(0, 20) : null) });
  } catch (e) { fail(res, e); }
});
platform.post('/:drn/ota/jobs/:job/progress', drnOk, staffOnly, async (req, res) => {
  try { res.json({ success: true, data: await ota.tabletProgress(req.params.drn, Number(req.params.job), req.body, actorOf(req)) }); } catch (e) { fail(res, e); }
});
platform.get('/:drn/ota/jobs/:job/events', drnOk, staffOnly, async (req, res) => {
  try { res.json({ success: true, data: await ota.jobEvents(req.params.drn, Number(req.params.job)) }); } catch (e) { fail(res, e); }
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
