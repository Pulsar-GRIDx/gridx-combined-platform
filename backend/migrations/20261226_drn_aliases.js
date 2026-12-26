// ═══════════════════════════════════════════════════════════════════════════
// MIGRATION 2026-12-26 — retired meter DRNs (authorised DRN changes)
//
// Creates ONE new table; no existing table or row is changed:
//   MeterDrnAliases  one row per retired DRN -> the meter's current DRN.
//
// A DRN listed here is never accepted again from a meter: split-meter reports,
// OTA chunk requests and meter registrations for it are refused (410
// drn_retired), so a stale firmware image or a sync job cannot recreate the
// meter under its old identity. The data migration itself (moving the rows
// of the meter to the new DRN) is a separate, audited, reversible SQL script.
//
// Idempotent; runs at startup unless RUN_MIGRATIONS_ON_START=false.
// Rollback: the old code ignores this table; DROP it only if unwanted.
// ═══════════════════════════════════════════════════════════════════════════

function q(conn, sql, params) {
  return new Promise(function(resolve, reject) {
    conn.query(sql, params || [], function(err, rows) { if (err) reject(err); else resolve(rows); });
  });
}

var TABLES = {
  MeterDrnAliases:
    'CREATE TABLE IF NOT EXISTS MeterDrnAliases (' +
    '  old_drn VARCHAR(13) NOT NULL PRIMARY KEY,' +
    '  new_drn VARCHAR(13) NOT NULL,' +
    '  reason VARCHAR(255) NOT NULL,' +
    '  authorised_by VARCHAR(64) NOT NULL,' +
    '  migrated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,' +
    '  INDEX idx_drn_alias_new (new_drn)' +
    ') ENGINE=InnoDB',
};

async function migrate(conn, opts) {
  opts = opts || {};
  var log = opts.log || function(m) { console.log('[migrate:drn_aliases] ' + m); };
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
