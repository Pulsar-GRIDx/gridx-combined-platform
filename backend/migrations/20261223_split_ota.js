// ═══════════════════════════════════════════════════════════════════════════
// MIGRATION 2026-12-23 — GRIDx Split Meter firmware updates (OTA)
//
// Creates three NEW tables; no existing table or row is changed. Shared by
// combined-backend (meter download, Maintenance-app pull) and the OTA portal
// (upload, publish, push):
//   SplitOtaReleases  one row per signed Indoor/Outdoor firmware release
//   SplitOtaJobs      one row per update of one meter (portal push or tablet pull)
//   SplitOtaEvents    every state change of a job (history)
//
// Standard-meter OTA (fw_latest.json, firmware catalog, OTA table) is untouched.
// Idempotent; runs at startup unless RUN_MIGRATIONS_ON_START=false.
// Rollback: the old code ignores these tables; DROP them only if unwanted.
// ═══════════════════════════════════════════════════════════════════════════

function q(conn, sql, params) {
  return new Promise(function(resolve, reject) {
    conn.query(sql, params || [], function(err, rows) { if (err) reject(err); else resolve(rows); });
  });
}

var TABLES = {
  SplitOtaReleases:
    'CREATE TABLE IF NOT EXISTS SplitOtaReleases (' +
    '  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,' +
    "  device_class VARCHAR(16) NOT NULL DEFAULT 'SPLIT'," +
    '  target VARCHAR(8) NOT NULL,' +                       // INDOOR | OUTDOOR
    '  version VARCHAR(16) NOT NULL,' +
    '  hw_compat VARCHAR(64) NOT NULL,' +                   // IN-V1 or IN-V1|IN-V2
    '  notes TEXT NULL,' +
    '  size INT UNSIGNED NOT NULL, sha256 CHAR(64) NOT NULL,' +
    '  manifest VARCHAR(255) NOT NULL, signature VARCHAR(160) NOT NULL, key_id VARCHAR(40) NOT NULL,' +
    "  delivery VARCHAR(8) NOT NULL DEFAULT 'OTA'," +        // OTA | WIRED
    '  file_name VARCHAR(160) NOT NULL,' +
    "  status VARCHAR(12) NOT NULL DEFAULT 'DRAFT'," +      // DRAFT | PUBLISHED | WITHDRAWN
    '  uploaded_by VARCHAR(100) NULL, uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,' +
    '  published_by VARCHAR(100) NULL, published_at DATETIME NULL,' +
    '  UNIQUE KEY uq_split_ota_release (target, version)' +
    ') ENGINE=InnoDB',
  SplitOtaJobs:
    'CREATE TABLE IF NOT EXISTS SplitOtaJobs (' +
    '  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,' +
    '  DRN VARCHAR(13) NOT NULL,' +
    '  release_id INT NOT NULL,' +
    '  target VARCHAR(8) NOT NULL,' +
    '  source VARCHAR(8) NOT NULL,' +                       // PORTAL | TABLET
    "  state VARCHAR(16) NOT NULL DEFAULT 'QUEUED'," +
    '  from_version VARCHAR(16) NULL, to_version VARCHAR(16) NOT NULL,' +
    '  bytes_done INT UNSIGNED NOT NULL DEFAULT 0, size INT UNSIGNED NOT NULL,' +
    '  detail VARCHAR(255) NULL,' +
    '  created_by VARCHAR(100) NULL,' +
    '  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,' +
    '  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,' +
    '  finished_at DATETIME NULL,' +
    '  INDEX idx_split_ota_jobs_drn (DRN, created_at),' +
    '  INDEX idx_split_ota_jobs_state (state)' +
    ') ENGINE=InnoDB',
  SplitOtaEvents:
    'CREATE TABLE IF NOT EXISTS SplitOtaEvents (' +
    '  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,' +
    '  job_id BIGINT NOT NULL,' +
    '  DRN VARCHAR(13) NOT NULL,' +
    '  state VARCHAR(16) NOT NULL,' +
    '  detail VARCHAR(255) NULL,' +
    "  actor VARCHAR(100) NOT NULL DEFAULT 'meter'," +
    '  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,' +
    '  INDEX idx_split_ota_events_job (job_id, id)' +
    ') ENGINE=InnoDB',
};

async function migrate(conn, opts) {
  opts = opts || {};
  var log = opts.log || function(m) { console.log('[migrate:split_ota] ' + m); };
  var created = [];
  for (var name in TABLES) {
    var before = await q(conn, 'SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [name]);
    if (before[0].n > 0) continue;
    if (opts.dryRun) { log('would create ' + name); continue; }
    await q(conn, TABLES[name]);
    created.push(name);
  }
  log(created.length ? 'created ' + created.join(', ') : 'tables already present');
  return { created: created };
}

module.exports = { migrate: migrate, TABLES: TABLES };

if (require.main === module) {
  migrate(require('../config/db'), { dryRun: process.argv.includes('--dry-run') })
    .then(function() { process.exit(0); }, function(e) { console.error(e.message); process.exit(1); });
}
