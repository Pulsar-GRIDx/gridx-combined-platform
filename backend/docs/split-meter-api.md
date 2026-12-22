# Split meter (Indoor + Outdoor over PLC) — API, database and deployment

Branch: `feature/split-meter-gsm-integration` (from `deploy/production-multi-meter`).

A GRIDx **split meter** is two units under one DRN:

| Unit | Role |
|---|---|
| Indoor Unit (ESP32-S3, firmware IN-2.5.0+) | Display and keypad, certified STS decoder, SIM800C GSM modem (SMS and GPRS) |
| Outdoor Unit (STM32, firmware V3.3.0+) | Metering, credit register, mains relay |

The units are linked by authenticated mains power-line communication (PLC).

Only the Indoor Unit talks to the backend. It reports for both units over GPRS, using the same meter registration as the original GRIDx firmware: `POST /meters/getAccessToken`, an RSA-2048-signed request carrying the meter's key.

## Database (migration `migrations/20261222_split_meter.js`)

The migration is additive and idempotent: `CREATE TABLE IF NOT EXISTS`, with no changes to existing tables.

| Table | Purpose |
|---|---|
| `MeterSplitStatus` | One row per DRN (primary key = DRN, so there are never duplicates). Stores the classification (`meter_class` SPLIT/STANDARD; a staff decision in `classified_by` overrides meter reports). Also holds the Indoor and Outdoor identity (serial, device id, firmware, hardware), the PLC link (state, session, pair id, mains TX, sessions/losses), GSM/SIM (state, SIM state, ICCID, IMEI, operator, CSQ, CREG, GPRS), the last credit and metering values, the last STS token result, and the raw last report. |
| `MeterSplitEvents` | Communication log: `registered`, `plc_link`, `gsm`, `firmware`, `identity`, `classification`, `sms_token`, `sms`, `sms_reply`, `credit`, and so on. |

Reports **never** create or modify `MeterProfileReal` (customer records). A split-meter report for a DRN with no profile is listed as *not commissioned* (`provisioned: false`) until the meter is registered through the normal Maintenance-app flow.

Fresh Outdoor readings are also written to the **existing** reading tables through the existing hardware models, so the existing dashboards, charts and customer endpoints keep working. "Fresh" means `out.src == "PLC"` and data no older than 600 s. The tables are:
- `MeteringPower`
- `MeterCumulativeEnergyUsage` (`units` = credit kWh, `active_energy` in Wh)
- `MeterLoadControl`
- `MeterCellularNetworkProperties`

Stale or missing Outdoor data is stored only in `MeterSplitStatus` and is never written as a reading.

## Endpoints

### Hardware (meter → backend)

`POST /meterSplitStatus/MeterLog/:drn`
- Authentication: the existing `meterAuth` (meter JWT from `/meters/getAccessToken`). A token for another DRN gets 403 `{err:535}`, and customer or staff tokens get 403.
- `verified` in the reply is true only for a verified (key-pinned) meter token.
- Unauthenticated reports are accepted unless `METER_REQUIRE_TOKEN=true`, as for every other hardware route, but they are flagged `identity_verified = 0` and shown as "identity NOT verified".
- Limits: 1 report per 15 s per DRN (429 otherwise). Malformed bodies get 400.
- Reply: `{ ok: 1, t: <unix time>, verified: <bool>, created: <first report>, readings: <rows written> }`.

Body (`v: 1`; every group is optional except `v`):

```json
{"v":1,"cls":"SPLIT","ts":1797950909,
 "in":{"sn":"GXI-…","id":"969411F4","fw":"IN-2.5.0","hw":"IN-V1 rev 2026-11-10","up":96},
 "out":{"src":"PLC","id":"631ECBBE","sn":"GXO…","fw":"3.3.0","hw":"OUT-V1","age":4,
        "cr":24.85,"crv":1,"cra":4,"ld":1,"ms":"NO LOAD","ps":"OK","v":232.2,"i":0,"p":0,"e":2.331},
 "plc":{"st":"SESSION","ses":1,"tx":1,"com":1,"n":1,"loss":0,"rx":4,"pair":"0C2FE4D5"},
 "gsm":{"st":"REGISTERED + GPRS","sim":"READY","iccid":"…","imei":"…","op":"MTC","csq":31,"creg":1,"gprs":1,"ph":""},
 "sts":{"res":"ACCEPTED","ch":"SMS","age":12},
 "geyser":{"on":0,"ctl":0},
 "ev":[["plc_link","PLC session UP (SESSION)"]]}
```

STS token records still go to the existing `POST /meterSTSTokesInfo/MeterLog/:drn` route, unchanged.

### Platform (`/cb/split-meter`, JWT required)

| Method and path | Who | Returns |
|---|---|---|
| `GET /cb/split-meter` | staff | every split-meter record |
| `GET /cb/split-meter/:drn` | staff | full detail: indoor, outdoor, plc, gsm, credit, metering, lastToken, provisioned, identityVerified, lastCommunication. Returns 404 `"no split-meter record for this DRN"` if the meter has never reported. |
| `GET /cb/split-meter/:drn/events?limit=n` | staff | communication log (newest first, at most 500) |
| `POST /cb/split-meter/:drn/classification` `{meterClass}` | staff | sets SPLIT or STANDARD and logs who did it |
| `GET /cb/split-meter/:drn/summary` | customer (own meter only, through the `meterOwnership` allow-list) and staff | customer-safe fields: meterClass, indoorOnline, outdoorLinked, gsmRegistered, signalDbm, credit, loadOn, powerW, lastToken, lastCommunication. No serials, ICCID, IMEI or pair id. A meter that is not a split meter returns `meterClass: "STANDARD"`. |

**Online rules**
- The Indoor Unit is online if its last report is no more than 31 minutes old. It reports every 600 s, so 3 missed reports mean offline.
- The Outdoor Unit is "linked" when the Indoor Unit is online and the PLC session is up.

**Existing endpoints that gained fields (additive only)**
- `/cb/meters-list` and `/cb/meter-config/meter-profiles` add `meterClass` and `provisioned`, and append split meters that have reported but are not commissioned.
- `/cb/customer/meters` adds `meterClass`.

If the migration has not run yet, every addition degrades to "STANDARD" (`ER_NO_SUCH_TABLE` is caught).

## Clients

| Client | Branch | What uses this |
|---|---|---|
| Web UI (this repo, `src/`) | this branch | `SplitMeterPanel` on the meter page, and the "Type" column on Meter Profiles |
| Maintenance app (GRIDx-Mainteance) | `feature/split-meter-gsm-integration` | "Split Meter" drawer screen: detail, events, classification |
| Customer app (GRIDx_Meter_android_app) | `feature/split-meter-gsm-integration` | "SPLIT METER" card on Meter Profile, using `/summary`. Hidden on 404, so the app is safe to ship before the backend. |
| Indoor firmware (GRIDX-PlC) | `split-meter-gsm-cloud-20261222` | IN-2.5.0 cloud service (`src/Services/Cloud`) |

## Deployment order (coordinated)

1. **Backend first.**
   1. Merge the branch into the production line.
   2. On the server, `cd ~/gridx-combined-backend && git pull && npm install`.
   3. Run the migration, either with `node migrations/20261222_split_meter.js` or at startup with `RUN_MIGRATIONS_ON_START=true`. It prints `{created:[…]}` and does nothing on a second run.
   4. `pm2 restart combined-backend`.
2. **Web UI.** Build (`npm run build`) and publish as usual.
3. **Check one meter.** Within 10 minutes of the restart, the Indoor Unit's next report should return HTTP 200, and `GET /cb/split-meter/<DRN>` (staff) should show the record.
   - Before the deploy, production answers this route with 403 `WRONG_TOKEN_KIND`. The firmware keeps its token and retries every 120 s.
4. **Verify the meter's identity** (optional, recommended). Register the meter in the Maintenance app (Register Meter): this opens a 24 h key-pinning window, or an admin can call `POST /meters/<DRN>/pin-window`. Then run `CLOUD REGISTER` on the Indoor console (or wait for the next token refresh). After that, its reports show "identity verified".
   - Use a controlled test account for engineering meters, never a customer's live account.
5. **Android apps** can ship in any order. Both handle the endpoint being absent.

Rollback: revert the merge and restart. The two new tables are harmless if left in place, or can be dropped. No existing table was changed.

## Tests

`tests/multiMeter/splitMeter.integration.test.js` runs 13 tests against a throwaway MySQL. They cover:
- registration with and without a key pin;
- the no-duplicate upsert;
- staff classification winning over meter reports;
- the stale-data guard;
- rate limit and malformed bodies;
- customer, staff and wrong-meter token checks;
- list decoration.

Run with `MM_TEST_DB_PORT=<port> npx jest -c tests/multiMeter/jest.config.js --runInBand tests/multiMeter/splitMeter.integration.test.js`.
