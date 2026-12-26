// Retired meter DRNs (table MeterDrnAliases, migration 20261226_drn_aliases).
//
// retiredTarget(drn) resolves to the meter's current DRN when `drn` was retired
// by an authorised DRN change, otherwise null. Results are cached for 30 s.
// If the table is missing (migration not run yet) nothing is treated as retired.
'use strict';

const TTL_MS = 30000;
let cache = { at: 0, map: new Map() };
let query = null;   // (sql, params) => Promise<rows>; set lazily or by tests

function defaultQuery(sql, params) {
  const db = require('../config/db');
  return new Promise((resolve, reject) => db.query(sql, params || [], (e, r) => (e ? reject(e) : resolve(r))));
}

async function load() {
  const run = query || defaultQuery;
  try {
    const rows = await run('SELECT old_drn, new_drn FROM MeterDrnAliases', []);
    cache = { at: Date.now(), map: new Map(rows.map((r) => [String(r.old_drn), String(r.new_drn)])) };
  } catch (e) {
    if (e && e.code === 'ER_NO_SUCH_TABLE') cache = { at: Date.now(), map: new Map() };
    else throw e;
  }
}

async function retiredTarget(drn) {
  if (!drn) return null;
  if (Date.now() - cache.at > TTL_MS) await load();
  return cache.map.get(String(drn)) || null;
}

// Express helper: answers 410 and returns true when the DRN is retired.
async function refuseRetired(res, drn, where) {
  const nd = await retiredTarget(drn);
  if (!nd) return false;
  console.warn('[drn-alias] %s refused for retired DRN %s (now %s)', where, drn, nd);
  res.status(410).json({ ok: 0, err: 'drn_retired', error: 'DRN ' + drn + ' was retired; this meter is now ' + nd, drn: nd });
  return true;
}

function _setQueryForTest(fn) { query = fn; cache = { at: 0, map: new Map() }; }

module.exports = { retiredTarget, refuseRetired, _setQueryForTest, TTL_MS };
