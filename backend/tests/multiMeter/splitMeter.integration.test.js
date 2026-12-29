/**
 * Split-meter classification and Indoor/Outdoor status — integration tests.
 *
 * Real Express app against a throwaway local MySQL database (same guard as
 * multiMeter.integration.test.js):
 *
 *   MM_TEST_DB_PORT=3407 npx jest -c tests/multiMeter/jest.config.js --runInBand tests/multiMeter/splitMeter
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2');

const HOST = process.env.MM_TEST_DB_HOST || '127.0.0.1';
const PORT = process.env.MM_TEST_DB_PORT;
const USER = process.env.MM_TEST_DB_USER || 'root';
const PASS = process.env.MM_TEST_DB_PASSWORD || '';
const DBNAME = (process.env.MM_TEST_DB_NAME || 'gridx_mm_test') + '_split';
const runnable = !!PORT && ['127.0.0.1', 'localhost'].includes(HOST) && /test/.test(DBNAME);
const d = runnable ? describe : describe.skip;

const SPLIT = '0000129999363';        // provisioned split meter (bench DRN)
const OTHER = '0260028359123';        // provisioned ordinary meter, owned by someone else
const NEW_SPLIT = '0000129999371';    // split meter that reports before commissioning

let request, app, db, svc;
let regKey = null;
const NEW_DRN = '0260129999363';      // authorised replacement DRN for SPLIT (2026-12-26)
const raw = (c, sql, p) => new Promise((res, rej) => c.query(sql, p || [], (e, r) => (e ? rej(e) : res(r))));
const q = (sql, p) => raw(db, sql, p);

function report(over) {
  return Object.assign({
    v: 1, cls: 'SPLIT', ts: Math.floor(Date.now() / 1000),
    in: { sn: 'GXI-B81F3FC65D00', id: '969411F4', fw: 'IN-2.5.0', hw: 'rev 2026-11-10', up: 3600 },
    out: { sn: 'GXO-0C2F', id: '0C2FE4D5', fw: '3.3.0', hw: 'V8', src: 'PLC', age: 20, cr: 24.933, crv: 1, cra: 20,
      ld: 1, lc: 1, ms: 'NORMAL', ps: 'CREDIT OK', v: 229.8, i: 8.07, p: 1757, va: 1770, pf: 0.99, e: 123.456 },
    plc: { st: 'CONNECTED', ses: 1, tx: 1, pair: '0C2FE4D5', com: 1, n: 3, loss: 0, rx: 2 },
    gsm: { st: 'REGISTERED + GPRS', sim: 'READY', iccid: '89264010019012969089', imei: '868345033592163', op: 'MTC', csq: 26, creg: 1, gprs: 1, ph: '' },
    sts: { res: 'Token accepted', ch: 'SMS', age: 30 },
    geyser: { on: 0, ctl: 0 },
    ev: [['sms_token', 'SMS token from +2648***538: accepted']],
  }, over || {});
}
function meterKey() { return crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }); }
function signed(drn, key) {
  const inner = JSON.stringify({ DRN: drn, drn: drn, nonce: crypto.randomInt(1, 2 ** 31), timestamp: Math.floor(Date.now() / 1000),
    model: 'GRIDX-SPLIT-INDOOR', meterClass: 'SPLIT', firmwareVersion: 'IN-2.5.0',
    publicKey: key.publicKey.export({ type: 'spki', format: 'der' }).toString('base64') });
  return { request: inner, signature: crypto.sign('sha256', Buffer.from(inner), { key: key.privateKey, padding: crypto.constants.RSA_PKCS1_PADDING }).toString('base64') };
}
const staff = () => require('jsonwebtoken').sign({ Admin_ID: 7, Email: 'tech@example.test', AccessLevel: 'ADMIN', access_type: 'BOTH' }, process.env.SECRET_KEY, { expiresIn: '1h' });
const post = (url, token, body) => { const r = request(app).post(url); return (token ? r.set('Authorization', 'Bearer ' + token) : r).send(body); };
const get = (url, token) => { const r = request(app).get(url); return token ? r.set('Authorization', 'Bearer ' + token) : r; };

d('split meter', () => {
  let meterToken, customerToken, migration;

  beforeAll(async () => {
    const root = mysql.createConnection({ host: HOST, port: Number(PORT), user: USER, password: PASS, multipleStatements: true });
    await raw(root, 'DROP DATABASE IF EXISTS `' + DBNAME + '`');
    await raw(root, 'CREATE DATABASE `' + DBNAME + '`');
    await raw(root, 'USE `' + DBNAME + '`');
    await raw(root, fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    // reading tables the ingestion writes to (columns as the production code inserts them)
    await raw(root, 'ALTER TABLE MeteringPower ADD reactive_power DOUBLE, ADD apparent_power DOUBLE, ADD temperature DOUBLE, ' +
      'ADD frequency DOUBLE, ADD power_factor DOUBLE, ADD record_time BIGINT, ADD source INT');
    await raw(root, 'CREATE TABLE MeterCumulativeEnergyUsage (id INT AUTO_INCREMENT PRIMARY KEY, DRN VARCHAR(20), active_energy DOUBLE, reactive_energy DOUBLE, ' +
      'units DOUBLE, tamper_state INT, tamp_time BIGINT, meter_reset INT, record_time BIGINT, source INT, date_time DATETIME DEFAULT CURRENT_TIMESTAMP)');
    await raw(root, 'CREATE TABLE MeterLoadControl (id INT AUTO_INCREMENT PRIMARY KEY, DRN VARCHAR(20), geyser_state INT, geyser_control INT, mains_state VARCHAR(4), ' +
      'mains_control INT, date_time DATETIME DEFAULT CURRENT_TIMESTAMP)');
    await raw(root, 'CREATE TABLE MeterCellularNetworkProperties (id INT AUTO_INCREMENT PRIMARY KEY, DRN VARCHAR(20), signal_strength VARCHAR(10), ' +
      'service_provider VARCHAR(40), sim_phone_number VARCHAR(20), IMEU VARCHAR(20), record_time BIGINT, date_time DATETIME DEFAULT CURRENT_TIMESTAMP)');
    await raw(root, 'CREATE TABLE MeterHeaterControlTable (id INT AUTO_INCREMENT PRIMARY KEY, DRN VARCHAR(50), user VARCHAR(50), state VARCHAR(50), ' +
      'processed VARCHAR(50), reason VARCHAR(50), date_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP, LowEnergyUnits INT, Source VARCHAR(45))');
    for (const [drn, name] of [[SPLIT, 'Engineering'], [OTHER, 'Neighbour']]) {
      await raw(root, 'INSERT INTO MeterProfileReal (DRN, Name, Surname, City, StreetName, HouseNumber) VALUES (?, ?, ?, ?, ?, ?)', [drn, name, 'Test', 'Windhoek', 'Main St', '1']);
    }
    const bcrypt = require('bcryptjs');
    await raw(root, 'INSERT INTO SystemUsers (Email, Password, FirstName, LastName, DRN) VALUES (?, ?, ?, ?, ?)',
      ['owner@example.test', bcrypt.hashSync('owner-pass', 4), 'Owner', 'Test', SPLIT]);
    root.end();

    Object.assign(process.env, {
      RDS_HOSTNAME: HOST, RDS_PORT: String(PORT), RDS_USERNAME: USER, RDS_PASSWORD: PASS, RDS_DB_NAME: DBNAME,
      SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      MQTT_BROKER: 'mqtt://127.0.0.1:9', MQTT_BROKER_URL: 'mqtt://127.0.0.1:9',
      RUN_MIGRATIONS_ON_START: 'false', NODE_ENV: 'test', METER_REQUIRE_TOKEN: 'false',
    });
    db = require('../../config/db');
    await require('../../migrations/20261029_customer_meters').migrate(db, { log: () => {} });
    migration = require('../../migrations/20261222_split_meter');
    request = require('supertest');
    app = require('../../app');
    jest.spyOn(require('../../services/mqttHandler'), 'publishCommand').mockImplementation(() => true);
    svc = require('../../splitMeter/splitMeterService');
    const tokens = require('../../middleware/tokens');
    const u = (await q('SELECT UserID, Email FROM SystemUsers WHERE Email = ?', ['owner@example.test']))[0];
    customerToken = tokens.signCustomer(u, SPLIT, 0);
  }, 120000);

  afterAll((done) => { if (db) db.end(() => done()); else done(); });
  beforeEach(() => svc._resetRateLimit());

  test('migration creates the two tables and is idempotent', async () => {
    const first = await migration.migrate(db, { log: () => {} });
    expect(first.created.sort()).toEqual(['MeterSplitEvents', 'MeterSplitStatus']);
    const second = await migration.migrate(db, { log: () => {} });
    expect(second.created).toEqual([]);
  });

  test('first report (no token yet) creates ONE record, unverified, and fills the existing reading tables', async () => {
    const r = await post('/meterSplitStatus/MeterLog/' + SPLIT, null, report());
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: 1, verified: false, created: true, readings: 4 });
    svc._resetRateLimit();
    const r2 = await post('/meterSplitStatus/MeterLog/' + SPLIT, null, report());
    expect(r2.body.created).toBe(false);
    const rows = await q('SELECT * FROM MeterSplitStatus WHERE DRN = ?', [SPLIT]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ meter_class: 'SPLIT', identity_verified: 0, iccid: '89264010019012969089', operator_name: 'MTC', report_count: 2 });
    expect((await q('SELECT units FROM MeterCumulativeEnergyUsage WHERE DRN = ?', [SPLIT]))[0].units).toBeCloseTo(24.933);
    expect((await q('SELECT active_energy FROM MeterCumulativeEnergyUsage WHERE DRN = ?', [SPLIT]))[0].active_energy).toBe(123456);
    expect((await q('SELECT voltage FROM MeteringPower WHERE DRN = ? AND record_time IS NOT NULL', [SPLIT]))[0].voltage).toBeCloseTo(229.8);
    expect((await q('SELECT mains_state FROM MeterLoadControl WHERE DRN = ?', [SPLIT]))[0].mains_state).toBe('1');
    expect((await q('SELECT signal_strength, IMEU FROM MeterCellularNetworkProperties WHERE DRN = ?', [SPLIT]))[0]).toMatchObject({ signal_strength: '26', IMEU: '868345033592163' });
    expect((await q('SELECT last_topic FROM MeterLastSeen WHERE DRN = ?', [SPLIT]))[0].last_topic).toBe('split_status');
    const ev = await q('SELECT event_type FROM MeterSplitEvents WHERE DRN = ? ORDER BY id', [SPLIT]);
    expect(ev.map((e) => e.event_type)).toEqual(['registered', 'sms_token', 'sms_token']);
  });

  test('signed registration (pin window open) gives a verified identity', async () => {
    expect((await post('/meters/pin-window', staff(), { drns: [SPLIT], hours: 1 })).status).toBe(200);
    regKey = meterKey();                     // kept: the DRN-change test re-registers the same Indoor Unit
    const reg = await post('/meters/getAccessToken', null, signed(SPLIT, regKey));
    expect(reg.status).toBe(200);
    meterToken = JSON.parse(reg.body.data).accessToken;
    const r = await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report());
    expect(r.body.verified).toBe(true);
    const ev = await q("SELECT detail FROM MeterSplitEvents WHERE DRN = ? AND event_type = 'identity'", [SPLIT]);
    expect(ev[0].detail).toMatch(/verified/);
  });

  test('a meter token cannot report for another meter; customer and staff tokens are not meter credentials', async () => {
    expect((await post('/meterSplitStatus/MeterLog/' + OTHER, meterToken, report())).status).toBe(403);
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, customerToken, report())).status).toBe(403);
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, staff(), report())).status).toBe(403);
  });

  test('malformed reports are rejected without writing', async () => {
    const before = (await q('SELECT report_count FROM MeterSplitStatus WHERE DRN = ?', [SPLIT]))[0].report_count;
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, { cls: 'SPLIT' })).status).toBe(400);
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, [1, 2])).status).toBe(400);
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ cls: 'TRIPLE' }))).status).toBe(400);
    expect((await post('/meterSplitStatus/MeterLog/12345', null, report())).status).toBe(400);
    expect((await q('SELECT report_count FROM MeterSplitStatus WHERE DRN = ?', [SPLIT]))[0].report_count).toBe(before);
  });

  test('reports faster than 15 s are refused (429)', async () => {
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report())).status).toBe(200);
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report())).status).toBe(429);
  });

  test('stale or simulated Outdoor data is stored as status but never as a reading', async () => {
    const n = async () => (await q('SELECT COUNT(*) AS n FROM MeterCumulativeEnergyUsage WHERE DRN = ?', [SPLIT]))[0].n;
    const before = await n();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ out: Object.assign(report().out, { age: 4000 }) }));
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ out: Object.assign(report().out, { src: 'SIM' }) }));
    expect(await n()).toBe(before);
  });

  test('PLC link loss is logged and keeps the last known Outdoor identity', async () => {
    const down = report({ out: { src: 'NONE' }, plc: { st: 'SEARCHING', ses: 0, tx: 1, com: 1, n: 3, loss: 1, rx: -1 } });
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, down)).status).toBe(200);
    const row = (await q('SELECT outdoor_serial, outdoor_fw, plc_session_up FROM MeterSplitStatus WHERE DRN = ?', [SPLIT]))[0];
    expect(row).toMatchObject({ outdoor_serial: 'GXO-0C2F', outdoor_fw: '3.3.0', plc_session_up: 0 });
    const ev = await q("SELECT detail FROM MeterSplitEvents WHERE DRN = ? AND event_type = 'plc_link' ORDER BY id DESC", [SPLIT]);
    expect(ev[0].detail).toMatch(/DOWN/);
  });

  test('staff detail shows Indoor, Outdoor, PLC and GSM separately', async () => {
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report());
    const r = await get('/cb/split-meter/' + SPLIT, staff());
    expect(r.status).toBe(200);
    const m = r.body.data;
    expect(m).toMatchObject({ drn: SPLIT, meterClass: 'SPLIT', provisioned: true, identityVerified: true, customerName: 'Engineering Test' });
    expect(m.indoor).toMatchObject({ online: true, serial: 'GXI-B81F3FC65D00', firmware: 'IN-2.5.0' });
    expect(m.outdoor).toMatchObject({ online: true, firmware: '3.3.0', dataSource: 'PLC' });
    expect(m.plc).toMatchObject({ sessionUp: true, pairId: '0C2FE4D5', paired: true });
    expect(m.gsm).toMatchObject({ registered: true, operator: 'MTC', signalDbm: -61, simState: 'READY' });
    expect(m.credit).toMatchObject({ kwh: 24.933, valid: true });
    expect(m.lastToken.result).toBe('Token accepted');
    const ev = await get('/cb/split-meter/' + SPLIT + '/events?limit=5', staff());
    expect(ev.body.data.length).toBe(5);
    expect((await get('/cb/split-meter/' + OTHER, staff())).status).toBe(404);
  });

  test('meters-list classifies split meters and lists uncommissioned ones without creating a profile', async () => {
    await post('/meterSplitStatus/MeterLog/' + NEW_SPLIT, null, report());
    const r = await get('/cb/meters-list', staff());
    const byDrn = Object.fromEntries(r.body.data.map((m) => [m.drn, m]));
    expect(byDrn[SPLIT]).toMatchObject({ meterClass: 'SPLIT', provisioned: true });
    expect(byDrn[OTHER]).toMatchObject({ meterClass: 'STANDARD', provisioned: true });
    expect(byDrn[NEW_SPLIT]).toMatchObject({ meterClass: 'SPLIT', provisioned: false });
    expect(await q('SELECT DRN FROM MeterProfileReal WHERE DRN = ?', [NEW_SPLIT])).toHaveLength(0);
  });

  test('staff classification wins over the class the meter reports', async () => {
    const r = await post('/cb/split-meter/' + NEW_SPLIT + '/classification', staff(), { meterClass: 'STANDARD' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ meterClass: 'STANDARD', classifiedBy: 'tech@example.test' });
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + NEW_SPLIT, null, report());
    expect((await q('SELECT meter_class FROM MeterSplitStatus WHERE DRN = ?', [NEW_SPLIT]))[0].meter_class).toBe('STANDARD');
    expect((await post('/cb/split-meter/' + NEW_SPLIT + '/classification', staff(), { meterClass: 'X' })).status).toBe(400);
    await post('/cb/split-meter/' + NEW_SPLIT + '/classification', staff(), { meterClass: 'SPLIT' });
  });

  test('customer sees only the safe summary of their own meter', async () => {
    const s = await get('/cb/split-meter/' + SPLIT + '/summary', customerToken);
    expect(s.status).toBe(200);
    expect(s.body.data).toMatchObject({ drn: SPLIT, meterClass: 'SPLIT', indoorOnline: true, outdoorLinked: true, gsmRegistered: true });
    expect(s.body.data.credit.kwh).toBeCloseTo(24.933);
    const json = JSON.stringify(s.body);
    for (const secret of ['89264010019012969089', '868345033592163', 'GXI-B81F3FC65D00', '0C2FE4D5']) expect(json).not.toContain(secret);
    expect((await get('/cb/split-meter/' + SPLIT, customerToken)).status).toBe(403);
    expect((await get('/cb/split-meter/' + SPLIT + '/events', customerToken)).status).toBe(403);
    expect((await get('/cb/split-meter', customerToken)).status).toBe(403);
    expect((await get('/cb/split-meter/' + OTHER + '/summary', customerToken)).status).toBe(403);
    expect((await post('/cb/split-meter/' + SPLIT + '/classification', customerToken, { meterClass: 'STANDARD' })).status).toBe(403);
    expect((await get('/cb/split-meter/' + SPLIT + '/summary')).status).toBe(401);
  });

  test('customer summary shows the geyser state and since when, only from a recorded switch', async () => {
    const sum = async () => (await get('/cb/split-meter/' + SPLIT + '/summary', customerToken)).body.data.geyser;
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ geyser: { on: 0, ctl: 0 } }));
    const off = await sum();
    expect(off.on).toBe(false);
    // no switch recorded yet: since is unknown, never the report time
    if ((await q("SELECT COUNT(*) AS n FROM MeterSplitEvents WHERE DRN = ? AND event_type = 'geyser'", [SPLIT]))[0].n === 0) expect(off.since).toBeNull();
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ geyser: { on: 1, ctl: 1 } }));
    const on = await sum();
    expect(on).toMatchObject({ on: true, controlled: true });
    expect(on.since).not.toBeNull();
    const ev = await q("SELECT detail FROM MeterSplitEvents WHERE DRN = ? AND event_type = 'geyser' ORDER BY id DESC LIMIT 1", [SPLIT]);
    expect(ev[0].detail).toBe('Geyser ON');
    // same state again: no new event, same since
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ geyser: { on: 1, ctl: 1 } }));
    expect((await sum()).since).toEqual(on.since);
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ geyser: { on: 0, ctl: 0 } }));
    expect((await sum()).on).toBe(false);
  });

  test('geyser commands reach the split meter over its GPRS command poll (it has no MQTT)', async () => {
    const poll = (body, token = meterToken) => post('/meterSplitStatus/Cmd/' + SPLIT, token, body || { ack: 0, gv: 0 });
    // only a verified meter token gets commands
    expect((await poll({ ack: 0 }, null)).status).toBe(401);

    // customer switches the geyser ON in the app
    const on = await post('/cb/geyser/control/' + SPLIT, customerToken, { action: 'on' });
    expect(on.status).toBe(200);
    let r = await poll();
    expect(r.status).toBe(200);
    expect(r.body.gc).toMatchObject({ on: 1 });
    expect(r.body.gm).toMatchObject({ m: 'manual' });
    const id = r.body.gc.id, gv = r.body.gm.v;
    // the meter applied it (relay in DRY-RUN): acknowledged, logged, not sent again
    r = await poll({ ack: id, gv, gey: { on: 0, ctl: 1, live: 0, m: 'MANUAL' } });
    expect(r.body.gc).toBeUndefined();
    expect((await q('SELECT processed FROM MeterHeaterControlTable WHERE id = ?', [id]))[0].processed).toBe('1');
    const ev = await q("SELECT detail FROM MeterSplitEvents WHERE DRN = ? AND event_type = 'command' ORDER BY id DESC LIMIT 1", [SPLIT]);
    expect(ev[0].detail).toMatch(/applied by the meter \(relay in DRY-RUN/);

    // the app reads what the meter reported, never the command
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ geyser: { on: 0, ctl: 1, live: 0, m: 'MANUAL', t: 0 } }));
    const lc = (await get('/meterLoadControl/getLastUpdate/' + SPLIT, customerToken)).body;
    expect(lc).toMatchObject({ meterClass: 'SPLIT', geyser_state: 0, geyser_control: 1, geyser_live: 0, geyser_mode: 'manual' });
    const st = (await get('/cb/geyser/status/' + SPLIT, customerToken)).body;
    expect(st).toMatchObject({ meterClass: 'SPLIT', geyser_state: 0, geyser_control: 1, geyser_live: 0 });

    // an old command is never replayed (customer has moved on): closed, not sent
    await q("INSERT INTO MeterHeaterControlTable (DRN, user, state, processed, reason, date_time) VALUES (?, 'x', '1', '0', 'old', NOW() - INTERVAL 20 MINUTE)", [SPLIT]);
    r = await poll({ ack: id, gv });
    expect(r.body.gc).toBeUndefined();
    expect((await q("SELECT processed FROM MeterHeaterControlTable WHERE reason = 'old'"))[0].processed).toBe('2');

    // timer: remaining seconds, and a new version
    expect((await post('/cb/geyser/timer/' + SPLIT, customerToken, { action: 'start', hours: 1, minutes: 0 })).status).toBe(200);
    r = await poll({ ack: id, gv });
    expect(r.body.gm.m).toBe('timer');
    expect(r.body.gm.rem).toBeGreaterThan(3590);
    expect(r.body.gm.v).not.toBe(gv);
    expect(r.body.gc).toBeUndefined();                    // a manual command never overrides the timer

    // schedule: app days [Mon..Sun] become the Indoor mask (bit0 = Sunday)
    expect((await post('/cb/geyser/schedules/' + SPLIT, customerToken,
      { start_hour: 5, start_minute: 0, end_hour: 6, end_minute: 30, days: [1, 0, 1, 0, 0, 0, 1] })).status).toBe(200);
    r = await poll({ ack: id, gv: 0 });
    expect(r.body.gm).toMatchObject({ m: 'schedule', s: '11,300,390' });   // Mon 2 + Wed 8 + Sun 1
  });

  test("the app's Current Load for a split meter is the Outdoor Unit's PLC measurement, never invented", async () => {
    svc._resetRateLimit();
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report())).status).toBe(200);
    let r = await get('/meterPower/getLastUpdate/' + SPLIT, customerToken);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ meterClass: 'SPLIT', source: 'PLC', active_power: 1757, voltage: 229.8, current: 8.07 });
    expect(r.body.frequency).toBeUndefined();
    expect(r.body.temperature).toBeUndefined();
    // the customer app calls the /cb paths (routes/meterDataRoutes.js): same answer there
    r = await get('/cb/meterPower/getLastUpdate/' + SPLIT, customerToken);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ meterClass: 'SPLIT', source: 'PLC', active_power: 1757 });
    const lc = await get('/cb/meterLoadControl/getLastUpdate/' + SPLIT, customerToken);
    expect(lc.status).toBe(200);
    expect(lc.body).toMatchObject({ meterClass: 'SPLIT' });
    expect(lc.body.geyser_state).toBeDefined();
    const hs = await get('/cb/meterHeaterState/getLastUpdate/' + SPLIT, customerToken);
    expect(hs.body).toMatchObject({ meterClass: 'SPLIT' });
    // link down: no measurement, so no load (not zero, not the last value)
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ out: { src: 'NONE' }, plc: { st: 'SEARCHING', ses: 0, tx: 1, com: 1, n: 3, loss: 1, rx: -1 } }));
    r = await get('/meterPower/getLastUpdate/' + SPLIT, customerToken);
    expect(r.status).toBe(404);
    expect((await get('/cb/meterPower/getLastUpdate/' + SPLIT, customerToken)).status).toBe(404);
    // measurement older than 31 min: not current
    svc._resetRateLimit();
    await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report({ out: Object.assign(report().out, { age: 4000 }) }));
    expect((await get('/meterPower/getLastUpdate/' + SPLIT, customerToken)).status).toBe(404);
  });

  test('customer meter list carries the meter class', async () => {
    const r = await get('/cb/customer/meters', customerToken);
    expect(r.status).toBe(200);
    const list = r.body.meters || r.body.data || r.body;
    const m = (Array.isArray(list) ? list : []).find((x) => x.drn === SPLIT);
    expect(m).toBeDefined();
    expect(m.meterClass).toBe('SPLIT');
  });
  test('authorised DRN change: rows move, old DRN is refused, same Indoor Unit continues under the new DRN', async () => {
    await require('../../migrations/20261226_drn_aliases').migrate(db, { log: () => {} });
    const conn = mysql.createConnection({ host: HOST, port: Number(PORT), user: USER, password: PASS, database: DBNAME });
    const change = require('../../scripts/drnChange');
    const quiet = () => {};
    const before = (await q('SELECT COUNT(*) n FROM MeterSplitEvents WHERE DRN = ?', [SPLIT]))[0].n;
    // dry run writes nothing
    const dry = await change.run(conn, { old: SPLIT, new: NEW_DRN, reason: 'test', by: 'jest' }, quiet);
    expect(dry.applied).toBe(false);
    expect((await q('SELECT COUNT(*) n FROM MeterSplitStatus WHERE DRN = ?', [SPLIT]))[0].n).toBe(1);
    // a non-GRIDx target and a target already in use are refused
    await expect(change.run(conn, { old: SPLIT, new: '0000129999371', reason: 'x', by: 'jest', apply: true }, quiet)).rejects.toThrow(/not a valid GRIDx DRN/);
    await expect(change.run(conn, { old: SPLIT, new: OTHER, reason: 'x', by: 'jest', apply: true }, quiet)).rejects.toThrow(/already exists/);

    const audit = await change.run(conn, { old: SPLIT, new: NEW_DRN, reason: 'manufacturer code 0260', by: 'jest', apply: true }, quiet);
    expect(audit.applied).toBe(true);
    for (const t of ['MeterProfileReal', 'MeterSplitStatus', 'MeterDeviceKeys', 'MeterLastSeen', 'CustomerMeters', 'MeterCumulativeEnergyUsage']) {
      expect((await q('SELECT COUNT(*) n FROM ' + t + ' WHERE DRN = ?', [SPLIT]))[0].n).toBe(0);
      expect((await q('SELECT COUNT(*) n FROM ' + t + ' WHERE DRN = ?', [NEW_DRN]))[0].n).toBeGreaterThan(0);
    }
    expect((await q('SELECT COUNT(*) n FROM MeterSplitEvents WHERE DRN = ?', [NEW_DRN]))[0].n).toBe(before + 1);   // history kept + audit event
    expect((await q('SELECT new_drn FROM MeterDrnAliases WHERE old_drn = ?', [SPLIT]))[0].new_drn).toBe(NEW_DRN);
    expect((await q('SELECT COUNT(*) n FROM MeterProfileReal WHERE DRN = ?', [OTHER]))[0].n).toBe(1);            // other meter untouched

    require('../../lib/drnAliases')._setQueryForTest(null);   // drop the 30 s cache
    svc._resetRateLimit();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    // stale firmware / old token / unsigned: the old DRN is never accepted or recreated
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, null, report())).status).toBe(410);
    expect((await post('/meterSplitStatus/MeterLog/' + SPLIT, meterToken, report())).status).toBeGreaterThanOrEqual(401);
    expect((await post('/meters/getAccessToken', null, signed(SPLIT, regKey))).status).toBe(410);
    warn.mockRestore();
    expect((await q('SELECT COUNT(*) n FROM MeterSplitStatus WHERE DRN = ?', [SPLIT]))[0].n).toBe(0);
    expect((await q('SELECT COUNT(*) n FROM MeterLastSeen WHERE DRN = ?', [SPLIT]))[0].n).toBe(0);

    // the same Indoor Unit (pinned key moved with the meter) registers under the new DRN without a pin window
    const reg = await post('/meters/getAccessToken', null, signed(NEW_DRN, regKey));
    expect(reg.status).toBe(200);
    const tok = JSON.parse(reg.body.data).accessToken;
    svc._resetRateLimit();
    const r = await post('/meterSplitStatus/MeterLog/' + NEW_DRN, tok, report());
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ verified: true, created: false });
    // the customer keeps the meter under its new DRN
    require('../../services/customerMeterService').invalidate();   // the script runs out of process: the 10 s ownership cache expires
    const s = await get('/cb/split-meter/' + NEW_DRN + '/summary', customerToken);
    expect(s.status).toBe(200);
    expect(s.body.data.drn).toBe(NEW_DRN);

    // reversible
    const back = await change.run(conn, { revert: true, old: SPLIT, new: NEW_DRN, by: 'jest', apply: true }, quiet);
    expect(back.applied).toBe(true);
    expect((await q('SELECT COUNT(*) n FROM MeterSplitStatus WHERE DRN = ?', [SPLIT]))[0].n).toBe(1);
    expect((await q('SELECT COUNT(*) n FROM MeterSplitStatus WHERE DRN = ?', [NEW_DRN]))[0].n).toBe(0);
    expect((await q('SELECT COUNT(*) n FROM MeterDrnAliases', []))[0].n).toBe(0);
    await new Promise((res) => conn.end(res));
  });
});
