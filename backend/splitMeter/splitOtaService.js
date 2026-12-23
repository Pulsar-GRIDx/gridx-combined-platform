// GRIDx Split Meter OTA, combined-backend side:
//   - the Indoor Unit learns of a portal job in the reply to its status report,
//     downloads the image in chunks (meter token) and reports progress in its
//     reports;
//   - the Maintenance app (technician token) lists eligible releases for the
//     meter it is connected to, downloads the signed package and records the
//     update it performs over BLE (pull).
// Releases are uploaded and published, and push jobs created, in the OTA portal
// (gridx-ota-portal/splitOta.js). Tables: migrations/20261223_split_ota.js.
// Rules (classes, targets, eligibility, signatures): splitOtaRules.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const db = require('../config/db');
const rules = require('./splitOtaRules');

const FW_DIR = process.env.SPLIT_OTA_DIR || path.join(os.homedir(), 'gridx-split-firmware');
const CHUNK_MAX = 4096;

function q(sql, params) {
  return new Promise((resolve, reject) => db.query(sql, params || [], (e, r) => (e ? reject(e) : resolve(r))));
}
function err(status, msg) { const e = new Error(msg); e.status = status; return e; }

async function event(job, state, detail, actor) {
  await q('INSERT INTO SplitOtaEvents (job_id, DRN, state, detail, actor) VALUES (?, ?, ?, ?, ?)',
    [job.id, job.DRN, state, detail ? String(detail).slice(0, 255) : null, actor || 'meter']);
}

async function setState(job, state, detail, actor, bytes) {
  if (rules.FINAL_JOB_STATES.includes(job.state)) return false;        // a finished job never changes again
  const changed = job.state !== state;
  const fin = rules.FINAL_JOB_STATES.includes(state);
  await q('UPDATE SplitOtaJobs SET state = ?, detail = COALESCE(?, detail), bytes_done = GREATEST(bytes_done, ?)' +
    (fin ? ', finished_at = NOW()' : '') + ' WHERE id = ?', [state, detail || null, bytes || 0, job.id]);
  if (changed) await event(job, state, detail, actor);
  job.state = state;
  return changed;
}

async function meterRow(drn) {
  return (await q('SELECT * FROM MeterSplitStatus WHERE DRN = ?', [drn]))[0] || null;
}
async function activeJob(drn) {
  return (await q('SELECT * FROM SplitOtaJobs WHERE DRN = ? AND state IN (?) ORDER BY id DESC LIMIT 1', [drn, rules.ACTIVE_JOB_STATES]))[0] || null;
}

// ── meter: report reply ─────────────────────────────────────────────────────
// ota: the "ota" object of the Indoor Unit's report (its persistent update state)
// returns the offer to put in the reply, or null
async function onReport(drn, ota, verified) {
  if (ota && ota.job) {
    const job = (await q('SELECT * FROM SplitOtaJobs WHERE id = ? AND DRN = ?', [Number(ota.job), drn]))[0];
    const st = rules.METER_STATE[String(ota.st || '')];
    if (job && st) {
      let detail = ota.err ? String(ota.err) : null;
      if (st === 'CONFIRMED') detail = 'Indoor Unit confirmed ' + (ota.ver || job.to_version) + ' (rollback cancelled)';
      if (st === 'DOWNLOADING') detail = null;
      await setState(job, st, detail, 'meter', Number(ota.off) || 0);
    }
  }
  const job = (await q("SELECT j.*, r.manifest, r.signature, r.status AS rstatus FROM SplitOtaJobs j JOIN SplitOtaReleases r ON r.id = j.release_id " +
    "WHERE j.DRN = ? AND j.source = 'PORTAL' AND j.target = 'INDOOR' AND j.state IN ('QUEUED','OFFERED','DOWNLOADING') ORDER BY j.id LIMIT 1", [drn]))[0];
  if (!job) return null;
  if (job.rstatus !== 'PUBLISHED') { await setState(job, 'CANCELLED', 'release withdrawn before installation', 'backend'); return null; }
  if (!verified) {
    if (job.state === 'QUEUED') await event(job, 'QUEUED', 'offer withheld: report not signed by a verified meter token', 'backend');
    return null;
  }
  if (job.state === 'QUEUED') await setState(job, 'OFFERED', 'offered to the Indoor Unit in its report reply', 'backend');
  return { job: job.id, m: job.manifest, s: job.signature };
}

// ── meter: image chunk ─────────────────────────────────────────────────────
async function chunk(drn, body) {
  const id = Number(body && body.job), off = Number(body && body.off), len = Math.min(Number(body && body.len) || CHUNK_MAX, CHUNK_MAX);
  if (!Number.isInteger(id) || !Number.isInteger(off) || off < 0 || len <= 0) throw err(400, 'job, off, len required');
  const job = (await q('SELECT j.*, r.file_name, r.size AS rsize, r.status AS rstatus FROM SplitOtaJobs j JOIN SplitOtaReleases r ON r.id = j.release_id WHERE j.id = ? AND j.DRN = ?', [id, drn]))[0];
  if (!job) throw err(404, 'no such job for this meter');
  if (job.state === 'CANCELLED') throw err(409, 'job cancelled');
  if (job.rstatus !== 'PUBLISHED') { await setState(job, 'CANCELLED', 'release withdrawn during download', 'backend'); throw err(410, 'release withdrawn'); }
  if (job.source !== 'PORTAL' || !['OFFERED', 'DOWNLOADING'].includes(job.state)) throw err(409, 'job is ' + job.state);
  if (off >= job.rsize) throw err(416, 'offset beyond image');
  const n = Math.min(len, job.rsize - off);
  const fd = fs.openSync(path.join(FW_DIR, path.basename(job.file_name)), 'r');
  const buf = Buffer.alloc(n);
  try { fs.readSync(fd, buf, 0, n, off); } finally { fs.closeSync(fd); }
  if (job.state !== 'DOWNLOADING') await setState(job, 'DOWNLOADING', null, 'meter', off);
  else if (off % (64 * 1024) === 0 || off + n === job.rsize) await q('UPDATE SplitOtaJobs SET bytes_done = GREATEST(bytes_done, ?) WHERE id = ?', [off + n, id]);
  return { off, n, crc: rules.crc32(buf).toString(16), d: buf.toString('base64') };
}

// ── Maintenance app (technician) ───────────────────────────────────────────
function releaseView(r, meter, act) {
  const e = rules.eligibility(meter, r, act);
  return {
    id: r.id, target: r.target, version: r.version, hwCompat: r.hw_compat, notes: r.notes, size: r.size, sha256: r.sha256,
    delivery: r.delivery, publishedAt: r.published_at, eligible: e.eligible, wired: !!e.wired, reason: e.reason,
    manifest: e.eligible ? r.manifest : undefined, signature: e.eligible ? r.signature : undefined,
  };
}

// an interrupted tablet update (app restarted, tablet replaced) is resumed as
// the same job: the meter keeps what it received and continues from there
function resumable(act, r) {
  return !!(act && r && act.source === 'TABLET' && act.release_id === r.id && ['QUEUED', 'DOWNLOADING'].includes(act.state));
}

async function forMeter(drn) {
  const meter = await meterRow(drn);
  const act = await activeJob(drn);
  const rel = await q("SELECT * FROM SplitOtaReleases WHERE status = 'PUBLISHED' ORDER BY target, published_at DESC");
  const jobs = await q('SELECT id, release_id, target, source, state, from_version, to_version, bytes_done, size, detail, created_by, created_at, updated_at, finished_at FROM SplitOtaJobs WHERE DRN = ? ORDER BY id DESC LIMIT 20', [drn]);
  return {
    drn,
    deviceClass: meter && meter.meter_class === 'SPLIT' ? 'SPLIT' : 'STANDARD',
    deviceClassLabel: rules.DEVICE_CLASSES[meter && meter.meter_class === 'SPLIT' ? 'SPLIT' : 'STANDARD'],
    indoor: meter ? { fw: meter.indoor_fw, version: rules.fwNumber(meter.indoor_fw), hw: rules.hwRevision(meter.indoor_hw), lastSeen: meter.indoor_last_seen } : null,
    outdoor: meter ? { fw: meter.outdoor_fw, version: rules.fwNumber(meter.outdoor_fw), hw: rules.hwRevision(meter.outdoor_hw), delivery: 'WIRED', limit: rules.OUTDOOR_LIMIT } : null,
    identityVerified: !!(meter && meter.identity_verified),
    activeJob: act,
    releases: rel.map((r) => Object.assign(releaseView(r, meter, act), resumable(act, r) ? { resumeJob: act.id } : {})),
    jobs,
  };
}

async function image(id) {
  const r = (await q("SELECT * FROM SplitOtaReleases WHERE id = ? AND status = 'PUBLISHED'", [id]))[0];
  if (!r) throw err(404, 'release not published');
  if (r.delivery !== 'OTA') throw err(409, rules.OUTDOOR_LIMIT);
  return { file: path.join(FW_DIR, path.basename(r.file_name)), release: r };
}

// tablet pull: the technician starts an update over BLE
async function startTabletJob(drn, releaseId, actor, installedOverride) {
  const meter = await meterRow(drn);
  const r = (await q('SELECT * FROM SplitOtaReleases WHERE id = ?', [releaseId]))[0];
  const act = await activeJob(drn);
  // the tablet reads the installed version from the meter itself (BLE); the
  // eligibility check uses whichever of server/meter is newer, never older
  let m = meter;
  if (meter && installedOverride && rules.verCmp(rules.fwNumber(installedOverride), rules.fwNumber(meter.indoor_fw)) > 0) {
    m = Object.assign({}, meter, { indoor_fw: installedOverride });
  }
  if (resumable(act, r)) {
    await event(act, act.state, 'resumed from the Maintenance app', actor);
    return { id: act.id, resumed: true, manifest: r.manifest, signature: r.signature, size: r.size, sha256: r.sha256, version: r.version };
  }
  const e = rules.eligibility(m, r, act);
  if (!e.eligible) throw err(409, e.reason);
  const res = await q("INSERT INTO SplitOtaJobs (DRN, release_id, target, source, state, from_version, to_version, size, created_by, detail) VALUES (?, ?, ?, 'TABLET', 'QUEUED', ?, ?, ?, ?, ?)",
    [drn, r.id, r.target, e.installed, r.version, r.size, actor, 'started from the Maintenance app (BLE)']);
  const job = { id: res.insertId, DRN: drn, state: 'QUEUED' };
  await event(job, 'QUEUED', 'tablet pull ' + e.installed + ' -> ' + r.version, actor);
  return { id: res.insertId, manifest: r.manifest, signature: r.signature, size: r.size, sha256: r.sha256, version: r.version };
}

const TABLET_STATES = ['DOWNLOADING', 'INSTALLING', 'CONFIRMING', 'CONFIRMED', 'FAILED', 'CANCELLED', 'ROLLED_BACK'];
async function tabletProgress(drn, jobId, body, actor) {
  const job = (await q("SELECT * FROM SplitOtaJobs WHERE id = ? AND DRN = ? AND source = 'TABLET'", [jobId, drn]))[0];
  if (!job) throw err(404, 'no such tablet job for this meter');
  const st = String(body && body.state || '');
  if (!TABLET_STATES.includes(st)) throw err(400, 'state must be one of ' + TABLET_STATES.join(', '));
  if (st === 'CONFIRMED') {
    // only the meter itself can confirm: the tablet passes on what the Indoor
    // Unit said over BLE (ota:status CONFIRMED and the running version)
    if (rules.fwNumber(body.running) !== job.to_version) throw err(409, 'the meter does not report ' + job.to_version + ' as running');
  }
  await setState(job, st, body && body.detail ? String(body.detail) : null, actor, Number(body && body.bytes) || 0);
  return (await q('SELECT * FROM SplitOtaJobs WHERE id = ?', [jobId]))[0];
}

async function jobEvents(drn, jobId) {
  return q('SELECT state, detail, actor, created_at FROM SplitOtaEvents WHERE job_id = ? AND DRN = ? ORDER BY id', [jobId, drn]);
}

module.exports = { onReport, chunk, forMeter, image, startTabletJob, tabletProgress, jobEvents, FW_DIR };
