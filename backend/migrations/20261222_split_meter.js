// ═══════════════════════════════════════════════════════════════════════════
// MIGRATION 2026-12-22 — split-meter classification and Indoor/Outdoor status
//
// A GRIDx SPLIT METER is two units: the Indoor Unit (ESP32-S3: display,
// keypad, certified STS decoder, SIM800C GSM modem) and the Outdoor Unit
// (STM32: metering, credit register, mains relay), linked by authenticated
// power-line communication (PLC). The Indoor Unit reports both units to the
// platform over GPRS (POST /meterSplitStatus/MeterLog/:drn).
//
// Creates two NEW tables; no existing table or row is changed:
//   MeterSplitStatus  one row per meter (DRN primary key = no duplicates):
//                     classification + latest Indoor / Outdoor / PLC / GSM state
//   MeterSplitEvents  communication log (registration, link and GSM state
//                     changes, SMS token results), newest first
//
// The meter's normal readings still go to the existing tables
// (MeteringPower, MeterCumulativeEnergyUsage, MeterLoadControl,
// MeterCellularNetworkProperties, MeterLastSeen), so every existing page and
// app keeps working for split meters.
//
// Idempotent (CREATE TABLE IF NOT EXISTS). Runs at startup unless
// RUN_MIGRATIONS_ON_START=false; by hand: node migrations/20261222_split_meter.js
// Rollback: the old code ignores both tables; DROP them only if unwanted.
// ═══════════════════════════════════════════════════════════════════════════

function q(conn, sql, params) {
  return new Promise(function(resolve, reject) {
    conn.query(sql, params || [], function(err, rows) { if (err) reject(err); else resolve(rows); });
  });
}

var TABLES = {
  MeterSplitStatus:
    'CREATE TABLE IF NOT EXISTS MeterSplitStatus (' +
    '  DRN VARCHAR(13) NOT NULL PRIMARY KEY,' +
    "  meter_class VARCHAR(16) NOT NULL DEFAULT 'SPLIT'," +
    '  classified_by VARCHAR(100) NULL, classified_at DATETIME NULL,' +
    '  identity_verified TINYINT(1) NOT NULL DEFAULT 0,' +
    // Indoor Unit
    '  indoor_serial VARCHAR(32) NULL, indoor_device_id VARCHAR(16) NULL, indoor_fw VARCHAR(40) NULL,' +
    '  indoor_hw VARCHAR(40) NULL, indoor_uptime_s INT UNSIGNED NULL, indoor_last_seen DATETIME NULL,' +
    // Outdoor Unit (as last reported over PLC)
    '  outdoor_serial VARCHAR(32) NULL, outdoor_device_id VARCHAR(16) NULL, outdoor_fw VARCHAR(40) NULL,' +
    '  outdoor_hw VARCHAR(40) NULL, outdoor_last_report DATETIME NULL, outdoor_data_source VARCHAR(12) NULL,' +
    // PLC link between the units
    '  pair_id VARCHAR(8) NULL, pair_commissioned TINYINT(1) NULL, plc_state VARCHAR(24) NULL,' +
    '  plc_session_up TINYINT(1) NULL, plc_mains_tx TINYINT(1) NULL, plc_sessions INT UNSIGNED NULL,' +
    '  plc_losses INT UNSIGNED NULL, plc_last_rx_s INT NULL,' +
    // credit and metering (Outdoor Unit values)
    '  credit_kwh DECIMAL(12,3) NULL, credit_valid TINYINT(1) NULL, credit_age_s INT NULL,' +
    '  load_on TINYINT(1) NULL, meter_state VARCHAR(24) NULL, prepaid_state VARCHAR(24) NULL,' +
    '  voltage DECIMAL(8,2) NULL, current_a DECIMAL(8,3) NULL, power_w DECIMAL(10,1) NULL, energy_kwh DECIMAL(14,3) NULL,' +
    // GSM / SIM (Indoor Unit SIM800C)
    '  gsm_state VARCHAR(32) NULL, sim_state VARCHAR(24) NULL, iccid VARCHAR(22) NULL, imei VARCHAR(17) NULL,' +
    '  operator_name VARCHAR(32) NULL, csq TINYINT NULL, creg TINYINT NULL, gprs TINYINT(1) NULL, sim_phone VARCHAR(20) NULL,' +
    // STS (certified decoder in the Indoor Unit)
    '  last_token_result VARCHAR(64) NULL, last_token_channel VARCHAR(12) NULL, last_token_at DATETIME NULL,' +
    '  report_count INT UNSIGNED NOT NULL DEFAULT 0, last_report_json TEXT NULL,' +
    '  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,' +
    '  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' +
    ') ENGINE=InnoDB',
  MeterSplitEvents:
    'CREATE TABLE IF NOT EXISTS MeterSplitEvents (' +
    '  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,' +
    '  DRN VARCHAR(13) NOT NULL,' +
    '  event_type VARCHAR(32) NOT NULL,' +
    '  detail VARCHAR(255) NULL,' +
    "  source VARCHAR(12) NOT NULL DEFAULT 'meter'," +
    '  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,' +
    '  INDEX idx_split_events_drn (DRN, created_at)' +
    ') ENGINE=InnoDB',
};

async function migrate(conn, opts) {
  opts = opts || {};
  var log = opts.log || function(m) { console.log('[migrate:split_meter] ' + m); };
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
  require('dotenv').config();
  var db = require('../config/db');
  migrate(db, { dryRun: process.argv.indexOf('--dry-run') !== -1 })
    .then(function(r) { console.log(JSON.stringify(r)); db.end(function() { process.exit(0); }); })
    .catch(function(e) { console.error('Migration failed:', e.message); db.end(function() { process.exit(1); }); });
}
