#!/usr/bin/env node
// Authorised DRN change for ONE physical meter: moves every row that belongs to
// the meter from its old DRN to its new DRN, in one transaction, and records the
// old DRN as retired (MeterDrnAliases) so it can never be recreated.
//
//   node scripts/drnChange.js --old 0000129999363 --new 0260129999363 \
//        --reason "..." --by "<authoriser>" [--apply] [--audit <file.json>]
//   node scripts/drnChange.js --revert --old 0000129999363 --new 0260129999363 --by ... --apply
//
// Without --apply it is a dry run (counts only, nothing written).
// Safety:
//   - the new DRN must be a valid GRIDx DRN (0260 + 8-digit serial + Luhn)
//   - the new DRN must not exist in ANY DRN column (no merge, no duplicate meter)
//   - rows are matched by exact DRN equality only; no other meter is touched
//   - columns without an index are updated by primary key, so other meters'
//     rows are never locked by a full-table UPDATE
//   - the meter's pinned device key moves with it (same physical Indoor Unit)
//     and its token_version is bumped, so tokens issued for the old DRN die
//   - --revert moves the rows back and deletes the alias row
'use strict';

const drnLib = require('../lib/drn');

const NAME_FILTER =
  "(LOWER(COLUMN_NAME) LIKE '%drn%' OR LOWER(COLUMN_NAME) IN " +
  "('meterno','meternumber','meter_number','decoderreferencenumber'))";

function args(argv) {
  const a = { apply: false, revert: false };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--apply') a.apply = true;
    else if (k === '--revert') a.revert = true;
    else if (k.startsWith('--')) a[k.slice(2)] = argv[++i];
  }
  return a;
}

function qq(conn) {
  return (sql, p) => new Promise((res, rej) => conn.query(sql, p || [], (e, r) => (e ? rej(e) : res(r))));
}
const id = (s) => '`' + String(s).replace(/`/g, '``') + '`';

async function columns(q) {
  const cols = await q(
    'SELECT c.TABLE_NAME t, c.COLUMN_NAME c FROM information_schema.COLUMNS c ' +
    'JOIN information_schema.TABLES tb ON tb.TABLE_SCHEMA = c.TABLE_SCHEMA AND tb.TABLE_NAME = c.TABLE_NAME AND tb.TABLE_TYPE = \'BASE TABLE\' ' +
    "WHERE c.TABLE_SCHEMA = DATABASE() AND c.DATA_TYPE IN ('varchar','char','text') AND " + NAME_FILTER.replace(/COLUMN_NAME/g, 'c.COLUMN_NAME') +
    " AND c.TABLE_NAME <> 'MeterDrnAliases' ORDER BY c.TABLE_NAME, c.COLUMN_NAME");
  for (const x of cols) {
    const ix = await q('SELECT COUNT(*) n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? AND SEQ_IN_INDEX = 1', [x.t, x.c]);
    x.indexed = ix[0].n > 0;
    const pk = await q("SELECT COLUMN_NAME c FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = 'PRIMARY' ORDER BY ORDINAL_POSITION", [x.t]);
    x.pk = pk.length === 1 ? pk[0].c : null;
  }
  return cols;
}

async function count(q, cols, drn) {
  const out = [];
  for (const x of cols) {
    const r = await q('SELECT COUNT(*) n FROM ' + id(x.t) + ' WHERE ' + id(x.c) + ' = ?', [drn]);
    if (r[0].n > 0) out.push(Object.assign({ n: r[0].n }, x));
  }
  return out;
}

async function move(q, hits, from, to) {
  const moved = [];
  for (const x of hits) {
    let n = 0;
    if (x.indexed || !x.pk) {
      n = (await q('UPDATE ' + id(x.t) + ' SET ' + id(x.c) + ' = ? WHERE ' + id(x.c) + ' = ?', [to, from])).affectedRows;
    } else {
      // non-locking read of the primary keys, then update exactly those rows
      const ids = (await q('SELECT ' + id(x.pk) + ' k FROM ' + id(x.t) + ' WHERE ' + id(x.c) + ' = ?', [from])).map((r) => r.k);
      for (let i = 0; i < ids.length; i += 500) {
        const part = ids.slice(i, i + 500);
        n += (await q('UPDATE ' + id(x.t) + ' SET ' + id(x.c) + ' = ? WHERE ' + id(x.c) + ' = ? AND ' + id(x.pk) + ' IN (?)', [to, from, part])).affectedRows;
      }
    }
    if (n !== x.n) throw new Error(x.t + '.' + x.c + ': expected ' + x.n + ' rows, moved ' + n);
    moved.push({ table: x.t, column: x.c, rows: n, by: x.indexed || !x.pk ? 'index' : 'primary key' });
  }
  return moved;
}

async function run(conn, a, log) {
  log = log || console.log;
  const q = qq(conn);
  const oldDrn = String(a.old || ''), newDrn = String(a.new || '');
  if (!/^\d{13}$/.test(oldDrn) || !/^\d{13}$/.test(newDrn) || oldDrn === newDrn) throw new Error('--old and --new must be two different 13-digit DRNs');
  if (!a.by) throw new Error('--by <authoriser> is required');
  const from = a.revert ? newDrn : oldDrn, to = a.revert ? oldDrn : newDrn;
  const chk = drnLib.check(newDrn);
  if (!chk.valid) throw new Error('new DRN ' + newDrn + ' is not a valid GRIDx DRN: ' + JSON.stringify(chk));
  if (!a.revert && !a.reason) throw new Error('--reason is required');

  const cols = await columns(q);
  const clash = await count(q, cols, to);
  if (clash.length) throw new Error('target DRN ' + to + ' already exists in ' + clash.map((x) => x.t + '.' + x.c + '=' + x.n).join(', ') + ' - refusing to merge');
  const hits = await count(q, cols, from);
  const plan = hits.map((x) => ({ table: x.t, column: x.c, rows: x.n, by: x.indexed || !x.pk ? 'index' : 'primary key' }));
  log('[drn-change] ' + (a.revert ? 'REVERT ' : '') + from + ' -> ' + to + ': ' + plan.length + ' columns, ' + plan.reduce((s, x) => s + x.rows, 0) + ' rows');
  for (const p of plan) log('  ' + p.table + '.' + p.column + ': ' + p.rows + ' (' + p.by + ')');
  const audit = { action: a.revert ? 'revert' : 'drn_change', old_drn: oldDrn, new_drn: newDrn, from, to, authorised_by: a.by, reason: a.reason || null,
    started_at: new Date().toISOString(), check: chk, plan, applied: false };
  if (!a.apply) { log('[drn-change] dry run: nothing written (add --apply)'); return audit; }
  if (!hits.length) throw new Error('no rows found for ' + from);

  await q('START TRANSACTION');
  try {
    await q('SET FOREIGN_KEY_CHECKS = 0');           // parent and child rows are moved together below
    audit.moved = await move(q, hits, from, to);
    await q('SET FOREIGN_KEY_CHECKS = 1');
    const kv = await q('UPDATE MeterDeviceKeys SET token_version = token_version + 1 WHERE DRN = ?', [to]);
    audit.token_version_bumped = kv.affectedRows;
    if (a.revert) {
      await q('DELETE FROM MeterDrnAliases WHERE old_drn = ? AND new_drn = ?', [oldDrn, newDrn]);
    } else {
      await q('INSERT INTO MeterDrnAliases (old_drn, new_drn, reason, authorised_by) VALUES (?, ?, ?, ?)', [oldDrn, newDrn, String(a.reason).slice(0, 255), String(a.by).slice(0, 64)]);
      // aliases that pointed at the old DRN now point at the new one (repeat changes)
      await q('UPDATE MeterDrnAliases SET new_drn = ? WHERE new_drn = ?', [newDrn, oldDrn]);
    }
    const ev = await q("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'MeterSplitEvents'");
    if (ev[0].n) {
      await q('INSERT INTO MeterSplitEvents (DRN, event_type, detail, source) VALUES (?, ?, ?, ?)',
        [to, a.revert ? 'drn_reverted' : 'drn_migrated', ((a.revert ? 'DRN change reverted: ' : 'authorised DRN change: ') + from + ' -> ' + to + ' by ' + a.by).slice(0, 255), 'backend']);
    }
    // nothing may be left under the source DRN
    const left = await count(q, cols, from);
    if (left.length) throw new Error('rows left under ' + from + ': ' + left.map((x) => x.t + '.' + x.c).join(', '));
    await q('COMMIT');
  } catch (e) {
    await q('ROLLBACK').catch(() => {});
    await q('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    throw e;
  }
  audit.applied = true;
  audit.finished_at = new Date().toISOString();
  log('[drn-change] committed: ' + audit.moved.reduce((s, x) => s + x.rows, 0) + ' rows moved; old DRN ' + (a.revert ? 'restored' : 'retired'));
  return audit;
}

module.exports = { run };

if (require.main === module) {
  const a = args(process.argv);
  const mysql = require('mysql2');
  require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
  const conn = mysql.createConnection({ host: process.env.RDS_HOSTNAME, port: Number(process.env.RDS_PORT || 3306),
    user: process.env.RDS_USERNAME, password: process.env.RDS_PASSWORD, database: process.env.RDS_DB_NAME });
  run(conn, a).then((audit) => {
    if (a.audit) require('fs').writeFileSync(a.audit, JSON.stringify(audit, null, 1));
    conn.end(); process.exit(0);
  }, (e) => { console.error('[drn-change] FAILED, nothing committed: ' + e.message); conn.end(); process.exit(1); });
}
