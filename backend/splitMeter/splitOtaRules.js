// GRIDx Split Meter OTA: the rules every update path applies.
//
// THE SAME FILE is used by combined-backend (meter download + Maintenance-app
// pull, backend/splitMeter/splitOtaRules.js) and by the OTA portal (push,
// gridx-ota-portal/splitOtaRules.js). Change both copies together; the deploy
// check compares their hashes.
//
// Device classes: a meter is a "Standard GRIDx Meter" unless MeterSplitStatus
// records it as meter_class 'SPLIT'. Split-meter releases never go to standard
// meters and standard-meter firmware (catalog / fleet OTA) never to split meters.
//
// Targets: INDOOR (ESP32-S3, OTA over GPRS or BLE) and OUTDOOR (STM32F103C8:
// 64 KB flash, no bootloader, so firmware is recorded here but installed with
// the GRIDx Production Programmer over SWD - delivery 'WIRED').
//
// The manifest is signed (ECDSA P-256 / SHA-256) on the release machine; the
// Indoor Unit re-checks the signature, class, target, hardware, version and
// SHA-256 itself, so a server that is wrong or compromised still cannot make a
// meter install an unsigned, foreign or older image.
const crypto = require('crypto');

const DEVICE_CLASSES = { STANDARD: 'Standard GRIDx Meter', SPLIT: 'GRIDx Split Meter' };
const TARGETS = {
  INDOOR: { label: 'Indoor Unit', hwPrefix: 'IN-', delivery: 'OTA' },
  OUTDOOR: { label: 'Outdoor Unit', hwPrefix: 'OUT-', delivery: 'WIRED' },
};
const OUTDOOR_LIMIT = 'Outdoor Unit (STM32F103C8, 64 KB flash, 4 bytes free in V3.4.0, no bootloader): ' +
  'cannot be updated remotely. Install with the GRIDx Production Programmer (ST-Link/SWD) on site.';
const ACTIVE_JOB_STATES = ['QUEUED', 'OFFERED', 'DOWNLOADING', 'INSTALLING', 'CONFIRMING'];
const FINAL_JOB_STATES = ['CONFIRMED', 'FAILED', 'ROLLED_BACK', 'CANCELLED'];

// Public halves of the accepted signing keys (key id -> PEM). Not secret.
const SIGNING_KEYS = {
  'split-bench-2026-12':
    '-----BEGIN PUBLIC KEY-----\n' +
    'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEoNJhdKeXnV4QEVItW7DsK8uYNAGF\n' +
    'LejCokAN51YaylTSr0BryJs9xoouI/FHW1DfuGt49ax79gmnwRaqv/V/9g==\n' +
    '-----END PUBLIC KEY-----\n',
};

function verCmp(a, b) {
  const pa = String(a || '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0) ? -1 : 1;
  return 0;
}
// "IN-2.7.0" / "3.3.0" / "V3.3.0" -> "2.7.0"
function fwNumber(fw) {
  const m = String(fw || '').match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? m[1] + '.' + m[2] + '.' + m[3] : null;
}
// "IN-V1 rev 2026-11-10" -> "IN-V1"
function hwRevision(hw) {
  const m = String(hw || '').trim().match(/^[A-Z]+-[A-Z0-9.]+/i);
  return m ? m[0].toUpperCase() : null;
}

function parseManifest(m) {
  if (typeof m !== 'string' || !m.startsWith('GXOTA1;') || m.length > 250) return null;
  const f = {};
  for (const kv of m.split(';').slice(1)) { const i = kv.indexOf('='); if (i > 0) f[kv.slice(0, i)] = kv.slice(i + 1); }
  if (!f.cls || !f.tgt || !f.hw || !/^\d+\.\d+\.\d+$/.test(f.ver || '') || !/^\d+$/.test(f.size || '') || !/^[0-9a-f]{64}$/.test(f.sha256 || '')) return null;
  return { cls: f.cls, target: f.tgt, hw: f.hw.split('|'), version: f.ver, size: parseInt(f.size, 10), sha256: f.sha256 };
}

// Checks a release package before it is stored. Returns { ok, error, manifest }.
function checkPackage({ manifest, sig, keyId, image, target, version }) {
  const m = parseManifest(manifest);
  if (!m) return { ok: false, error: 'not a GRIDx split-meter manifest (GXOTA1)' };
  const pem = SIGNING_KEYS[keyId || 'split-bench-2026-12'];
  if (!pem) return { ok: false, error: 'unknown signing key ' + keyId };
  let good = false;
  try { good = crypto.verify('sha256', Buffer.from(manifest), pem, Buffer.from(String(sig || ''), 'base64')); } catch (e) { good = false; }
  if (!good) return { ok: false, error: 'signature verification failed: not signed with the GRIDx split-meter release key, or modified' };
  if (m.cls !== 'SPLIT') return { ok: false, error: 'manifest is for device class ' + m.cls + ', not GRIDx Split Meter' };
  if (!TARGETS[m.target]) return { ok: false, error: 'unknown target unit ' + m.target };
  if (target && target !== m.target) return { ok: false, error: 'manifest is for the ' + TARGETS[m.target].label + ', not the ' + (TARGETS[target] || {}).label };
  if (m.hw.some((h) => !h.startsWith(TARGETS[m.target].hwPrefix))) return { ok: false, error: 'hardware ' + m.hw.join('|') + ' does not belong to the ' + TARGETS[m.target].label };
  if (version && version !== m.version) return { ok: false, error: 'version ' + version + ' does not match the signed manifest (' + m.version + ')' };
  if (image) {
    if (image.length !== m.size) return { ok: false, error: 'image is ' + image.length + ' bytes, the manifest says ' + m.size };
    if (crypto.createHash('sha256').update(image).digest('hex') !== m.sha256) return { ok: false, error: 'image SHA-256 does not match the signed manifest' };
    if (m.target === 'INDOOR') {
      if (image[0] !== 0xE9) return { ok: false, error: 'not an ESP32 application image' };
      if (image.indexOf(Buffer.from('IN-' + m.version)) < 0) return { ok: false, error: 'image does not contain its version string IN-' + m.version };
    }
  }
  return { ok: true, manifest: m };
}

// meter: MeterSplitStatus row (or null); release: SplitOtaReleases row;
// activeJob: an unfinished job for this meter (any target) or null.
// Returns { eligible, wired, reason, installed }.
function eligibility(meter, release, activeJob) {
  if (!meter || meter.meter_class !== 'SPLIT') return { eligible: false, reason: 'not a GRIDx Split Meter (standard meters use the standard OTA)' };
  if (!release || release.status !== 'PUBLISHED') return { eligible: false, reason: 'release is not published' };
  const t = release.target;
  const installed = fwNumber(t === 'INDOOR' ? meter.indoor_fw : meter.outdoor_fw);
  const hw = hwRevision(t === 'INDOOR' ? meter.indoor_hw : meter.outdoor_hw);
  const compat = String(release.hw_compat || '').split('|');
  if (!installed) return { eligible: false, installed, reason: TARGETS[t].label + ' firmware version not reported yet' };
  if (!hw || !compat.includes(hw)) return { eligible: false, installed, reason: TARGETS[t].label + ' hardware ' + (hw || 'unknown') + ' is not in ' + compat.join('|') };
  const c = verCmp(release.version, installed);
  if (c === 0) return { eligible: false, installed, reason: 'already installed' };
  if (c < 0) return { eligible: false, installed, reason: 'older than the installed ' + installed + ' (no downgrade)' };
  if (t === 'OUTDOOR') return { eligible: false, wired: true, installed, reason: OUTDOOR_LIMIT };
  if (!meter.identity_verified) return { eligible: false, installed, reason: 'meter identity not verified by the backend (signed registration missing)' };
  if (activeJob) return { eligible: false, installed, reason: 'update job ' + activeJob.id + ' is still ' + activeJob.state };
  return { eligible: true, installed, reason: installed + ' -> ' + release.version };
}

// Indoor Unit report state -> job state
const METER_STATE = {
  RECEIVING: 'DOWNLOADING', VERIFYING: 'INSTALLING', REBOOTING: 'INSTALLING', 'PENDING CONFIRM': 'CONFIRMING',
  CONFIRMED: 'CONFIRMED', FAILED: 'FAILED', 'ROLLED BACK': 'ROLLED_BACK',
};

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

module.exports = {
  DEVICE_CLASSES, TARGETS, OUTDOOR_LIMIT, ACTIVE_JOB_STATES, FINAL_JOB_STATES, SIGNING_KEYS, METER_STATE,
  verCmp, fwNumber, hwRevision, parseManifest, checkPackage, eligibility, crc32,
};
