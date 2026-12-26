// ═══════════════════════════════════════════════════════════════════════════
// MIGRATION 2026-12-27 — PlatformAuditLog event types for meter associations
//
// PlatformAuditLog.type is an ENUM in production that never received the
// meter-association types the customer code writes, so every
// "Customer linked meter" / "unlinked meter" audit row was rejected
// ("Data truncated for column 'type'") and associations went unrecorded.
//
// Adds the missing values to the ENUM, keeping every existing value and its
// order (existing rows are unchanged). No-op when the column is not an ENUM
// (e.g. VARCHAR) or already has them. Idempotent; runs at startup.
// Rollback: not needed (extra ENUM values are harmless to old code).
// ═══════════════════════════════════════════════════════════════════════════

var REQUIRED = ['METER_LINK', 'METER_UNLINK', 'METER_LINK_FAILED'];

function q(conn, sql, params) {
  return new Promise(function(resolve, reject) {
    conn.query(sql, params || [], function(err, rows) { if (err) reject(err); else resolve(rows); });
  });
}

function parseEnum(columnType) {
  var m = /^enum\((.*)\)$/i.exec(String(columnType || '').trim());
  if (!m) return null;
  var out = [], re = /'((?:[^']|'')*)'/g, x;
  while ((x = re.exec(m[1]))) out.push(x[1].replace(/''/g, "'"));
  return out;
}

async function migrate(conn, opts) {
  opts = opts || {};
  var log = opts.log || function(msg) { console.log('[migrate:audit_types] ' + msg); };
  var rows = await q(conn,
    "SELECT COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT FROM INFORMATION_SCHEMA.COLUMNS " +
    "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'PlatformAuditLog' AND COLUMN_NAME = 'type'");
  if (!rows.length) { log('PlatformAuditLog.type not present - skipped'); return { changed: false, reason: 'absent' }; }
  var values = parseEnum(rows[0].COLUMN_TYPE);
  if (!values) { log('PlatformAuditLog.type is not an ENUM - nothing to do'); return { changed: false, reason: 'not_enum' }; }
  var missing = REQUIRED.filter(function(v) { return values.indexOf(v) === -1; });
  if (!missing.length) { log('ok (types present)'); return { changed: false, reason: 'present' }; }
  var all = values.concat(missing).map(function(v) { return "'" + v.replace(/'/g, "''") + "'"; }).join(',');
  var nullable = rows[0].IS_NULLABLE === 'YES' ? 'NULL' : 'NOT NULL';
  var def = rows[0].COLUMN_DEFAULT !== null && rows[0].COLUMN_DEFAULT !== undefined
    ? " DEFAULT '" + String(rows[0].COLUMN_DEFAULT).replace(/'/g, "''") + "'" : '';
  await q(conn, 'ALTER TABLE PlatformAuditLog MODIFY COLUMN `type` ENUM(' + all + ') ' + nullable + def);
  log('added ' + missing.join(', '));
  return { changed: true, added: missing };
}

if (require.main === module) {
  var conn = require('../config/db');
  migrate(conn).then(function(r) { console.log(JSON.stringify(r)); process.exit(0); })
    .catch(function(e) { console.error(e.message); process.exit(1); });
}

module.exports = { migrate: migrate, REQUIRED: REQUIRED, _parseEnum: parseEnum };
