# Production deployment record: split meter (2026-12-22/23)

Server: vm.gridx-meters.com (Ubuntu 22.04), pm2 app `combined-backend`, web root `/var/www/gridx-meters.com`.

## Before
- The live files were byte-identical, ignoring CRLF line endings, to `28300ec` (deploy/production-multi-meter). Code reaches the server by copying files, so the server's git HEAD (`8d62634`, 73 "uncommitted" files) does not reflect what runs there.
- The live web bundle `index-jYtbNojE.js` matched a fresh build of `28300ec`.
- Backups: full mysqldump (185 MB) plus code tree, git, nginx and pm2 state, in `~/backups/20261222_202828/` on the server, with an off-server copy (SHA-256 verified).

## Deployed (`63645a4`)
- 12 files (7 changed, 5 new): backend split-meter routes/service, app.js wiring, the migration, and the web split-meter panel. No new npm dependencies.
- Migration `20261222_split_meter.js` created `MeterSplitStatus` and `MeterSplitEvents`. No existing table changed.
- Restarted `combined-backend`. Web UI published as `index-DhwDj_ZM.js`; old assets kept for rollback.

## Verified with the real bench meter (DRN 0000129999363)
- Indoor IN-2.5.1 GPRS reports to `http://tech.gridx-meters.com/meterSplitStatus/MeterLog/<DRN>` are accepted (previously 403). The meter is classified SPLIT, and credit and energy also go into the existing reading tables. 72 automatic reports arrived overnight.
- Registered through the Maintenance app (technician sign-in) as ENGINEERING TEST / NOT A CUSTOMER. `MeterProfileReal` went 7→8 and `MeterLocationInfoTable` 5→6; customers unchanged.
- `CLOUD REGISTER` inside the key-pin window: reports are now "identity verified".

## Database credential rotation (2026-12-23)
- The `gridX-sql-admin` password was rotated with a MySQL dual-password switch-over (RETAIN/DISCARD), so no service lost database access. All 7 pm2 processes that use it (combined-backend, summary-refresh, sts-backend, backend, meter-server, client-backend, gridx-ota-portal) restart cleanly on the new password; the old one is rejected.
- `jobs/summaryRefresh.js` and the OTA portal's `server.js` no longer hard-code the password; they read `.env`.
- The plaintext passwords in QUICKSTART.md and MIGRATION_README.md were removed (2cb5de5). The old values remain in git history.

## Rollback
Restore the 7 files from `~/backups/20261222_202828/pre_deploy_files/`, put `webroot_index.html` back as the web root's `index.html`, and run `pm2 restart combined-backend`. The two new tables can stay.
