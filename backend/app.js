const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();

const app = express();

// Trust first proxy (NGINX)
app.set('trust proxy', 1);

// CORS
const allowedOrigins = [
  process.env.FRONTEND_DOMAIN,
  'https://pulsar-gridx.github.io',
  'https://client.gridx-meters.com',
].filter(Boolean);

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization'],
}));

// Middleware
app.use(express.json());
app.use(bodyParser.urlencoded({ extended: false }));
app.use(cookieParser());

// Rate limiter
const limiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 1000,
  message: 'Too many requests, please try again later.',
});
app.use(limiter);

// Set view engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Health check (at root)
app.get('/healthCheck', (req, res) => res.status(200).send('Healthy'));

// Import routes
const getRoutes = require('./meter/getSuburbEnergyRoute');
const meterPercentageRoutes = require('./routes/meterPercentageCountRoutes');
const meterRoutes = require('./routes/meterRoutes');
const suburbEnergyRoute = require('./meter/getSuburbEnergyRoute');
const adminAuthRoutes = require('./routes/adminAuthRoutes');
const notificationRoutes = require('./notifications/noficationsRoutes');
const financialRoutes = require('./routes/financialRoutes');
const suburbFinance = require('./financial/surburbFinance');
const meterProfileRoutes = require('./meterProfile/meterProfileRoutes');
const systemSettingsRoutes = require('./routes/systemSettingsRoutes');
const meterBillingRoutes = require('./meter/meterBillingRoutes');
const billingNotificationRoutes = require('./services/billingNotificationRoutes');
const postpaidRoutes = require('./billing/postpaidRoutes');
const meterRegistrationRoutes = require('./meter/meterRegistrationRoutes');
const meterDataRoutes = require('./routes/meterDataRoutes');
const mqttRoutes = require('./routes/mqttRoutes');
const summaryRoutes = require('./routes/summaryRoutes');
let otaRoutes;
try { otaRoutes = require('./routes/otaRoutes'); } catch (e) { /* optional */ }
const groupControlRoutes = require('./routes/groupControlRoutes');
const geyserControlRoutes = require('./routes/geyserControlRoutes');
const userNotificationRoutes = require('./routes/userNotificationRoutes');
const vendingRoutes = require('./vending/vendingRoutes');
const integrationRoutes = require('./vending/integrationRoutes');
const customerAuthRoutes = require('./routes/customerAuthRoutes');
const tamperRoutes = require('./routes/tamperRoutes');
// const vsmRoutes = require('./routes/vsmRoutes'); // VSM removed — production HSM configured in hsmService
const meterValidationRoutes = require('./routes/meterValidationRoutes');
const customerMeterRoutes = require('./routes/customerMeterRoutes');
const energyAnalyticsRoutes = require('./routes/energyAnalyticsRoutes');
const authorizedNumbersRoutes = require('./meter/authorizedNumbersRoutes');
const { confirmValidation } = require('./customer/meterValidationController');

// ─── Hardware routes (merged from GridX_express_generator2) ───
const hwMeterTokenRoutes = require('./hardware/meterTokenRoutes');
const hwMeterPowerRoutes = require('./hardware/meterPowerRoutes');
const hwMeterEnergyRoutes = require('./hardware/meterEnergyRoutes');
const hwMeterCellNetworkRoutes = require('./hardware/meterCellNetworkRoutes');
const hwMeterLoadControlRoutes = require('./hardware/meterLoadControlRoutes');
const hwMeterSTSTokesInfoRoutes = require('./hardware/meterSTSTokesInfoRoutes');
const hwMeterSendSTSTokenRoutes = require('./hardware/meterSendSTSTokenRoutes');
const hwMeterTariffRoutes = require('./hardware/meterTariffRoutes');
const hwMeterProfileRoutes = require('./hardware/meterProfileRoutes');
const hwSystemUsersRoutes = require('./hardware/hwSystemUsersRoutes');
const hwMeterLocationRoutes = require('./hardware/meterLocationRoutes');
const hwMeterNotificationsRoutes = require('./hardware/meterNotificationsRoutes');
const hwMeterCalibrationRoutes = require('./hardware/meterCalibrationRoutes');
const hwMeterResetRoutes = require('./hardware/meterResetRoute');
const hwMeterResetAuthNumbersRoutes = require('./hardware/meterResetAuthNumbersRoutes');
const hwMeterResetBLERoutes = require('./hardware/meterResetBLERoutes');
const hwTransformerRoutes = require('./hardware/transformerRoutes');
const hwMeterMainsControlRoutes = require('./hardware/LoadControl/meterMainsControlRoutes');
const hwMeterMainsStateRoutes = require('./hardware/LoadControl/meterMainsStateRoutes');
const hwMeterHeaterControlRoutes = require('./hardware/LoadControl/meterHeaterControlRoutes');
const hwMeterHeaterstateRoutes = require('./hardware/LoadControl/meterHeaterstateRoutes');
const hwMeterCreditTransferRoutes = require('./hardware/meterCreditTransferRoutes');
const hwPrepaidBillingRoutes = require('./hardware/PrepaidBillingRoutes');
const hwPostpaidBillingConfigRoutes = require('./hardware/PostpaidBillingConfigRoutes');
const hwFilesRoute = require('./hardware/files/filesRoute');
const hwMeterResponseNumberRoutes = require('./hardware/meterResponseNumberRoute');
const hwMeterEmergencyRoutes = require('./hardware/meterEmergencyRoutes');
const hwTariffUpdateStatusRoutes = require('./hardware/tariffUpdateStatusRoutes');
const hwMeterRegistrationRoutes = require('./hardware/registration/meterRegistrationRoutes');

// Rate limiter for hardware registration
const hwRegistrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'TOO_MANY_REQUESTS', message: 'Too many registration attempts. Try again in 15 minutes.' },
});

// Multi-meter accounts (CustomerMeters). Idempotent; creates the tables and
// backfills existing SystemUsers.DRN links. Customer authorisation fails
// closed until it has run. Set RUN_MIGRATIONS_ON_START=false to run it by
// hand instead (node migrations/20261029_customer_meters.js).
if (process.env.RUN_MIGRATIONS_ON_START !== 'false') {
  require('./migrations/20261222_split_meter').migrate(require('./config/db'))
    .catch(function(e) { console.error('[migrate:split_meter] FAILED:', e.message); });
  require('./migrations/20261223_split_ota').migrate(require('./config/db'))
    .catch(function(e) { console.error('[migrate:split_ota] FAILED:', e.message); });
  require('./migrations/20261226_drn_aliases').migrate(require('./config/db'))
    .catch(function(e) { console.error('[migrate:drn_aliases] FAILED:', e.message); });
  require('./migrations/20261227_audit_types').migrate(require('./config/db'))
    .catch(function(e) { console.error('[migrate:audit_types] FAILED:', e.message); });
  require('./migrations/20261029_customer_meters').migrate(require('./config/db'))
    .then(function(r) { console.log('[migrate:customer_meters] ok', JSON.stringify({ created: r.created, backfilled: r.backfilled, foreignKeys: r.foreignKeys, skippedForeignKeys: r.skippedForeignKeys, unmatchedLegacyUsers: r.unmatchedLegacyUsers.length })); })
    .catch(function(e) { console.error('[migrate:customer_meters] FAILED:', e.message); });
}

// Smart geyser reminders (low credit, hot water, bedtime) for manual-mode geysers.
// GEYSER_NUDGES=off disables them; not started under jest.
if (!process.env.JEST_WORKER_ID) require('./services/geyserNudgeService').start();

// Initialize MQTT handler (subscribes to meter telemetry topics)
const mqttHandler = require('./services/mqttHandler');
mqttHandler.init();

// Meter health routes (needed by both apiRouter and hardware routes)
const meterHealthRoutes = require('./meter/meterHealthRoutes');

// Create a sub-router for all API routes under /cb prefix
const apiRouter = express.Router();

// Public routes
apiRouter.use('/files', hwFilesRoute); // Firmware OTA (before global auth middleware)
apiRouter.use('/meter-registration', meterRegistrationRoutes);
const commissionReportPublicRoutes = require('./meterProfile/commissionReportPublicRoutes');
apiRouter.use('/commission-report', commissionReportPublicRoutes);
const homeClassificationPublicRoutes = require('./meterProfile/homeClassificationPublicRoutes');
apiRouter.use('/home-classification', homeClassificationPublicRoutes);
// Integration API (has own auth via API keys — must be before global auth routes)
apiRouter.use('/integration', integrationRoutes);

// Relay events & meter health (must be before admin auth routes to avoid interception)
apiRouter.use('/api/v1/relay-events', require('./meter/relayEventsRoutes'));
apiRouter.use('/api/v1/meter-health', meterHealthRoutes);

// Customer auth routes (public — before admin auth middleware)
apiRouter.use('/customer', customerAuthRoutes);
apiRouter.use('/customer', meterValidationRoutes);
// Signed-in customer: profile, meter list, link/unlink meters, logout
apiRouter.use('/customer', customerMeterRoutes.customer);
// Admin: customer <-> meter associations
apiRouter.use('/admin', customerMeterRoutes.admin);
apiRouter.use('/meterAuthorizedNumbers', authorizedNumbersRoutes);

// Authenticated routes
apiRouter.use('/', getRoutes);
apiRouter.use('/', meterRoutes);
apiRouter.use('/', suburbEnergyRoute);
apiRouter.use('/', adminAuthRoutes);
apiRouter.use('/', notificationRoutes);
apiRouter.use('/', meterPercentageRoutes);
apiRouter.use('/finance', financialRoutes);
apiRouter.use('/finance', suburbFinance);
apiRouter.use('/settings', meterProfileRoutes);
apiRouter.use('/systemSettings', systemSettingsRoutes);
apiRouter.use('/meter-billing', meterBillingRoutes);
apiRouter.use('/billing', billingNotificationRoutes);
apiRouter.use('/postpaid', postpaidRoutes);
apiRouter.use('/', meterDataRoutes);
apiRouter.use('/', mqttRoutes);
apiRouter.use('/', groupControlRoutes);
apiRouter.use('/', geyserControlRoutes);
apiRouter.use('/', userNotificationRoutes);
apiRouter.use('/vending', vendingRoutes);
apiRouter.use('/', tamperRoutes);
// apiRouter.use('/', vsmRoutes); // VSM removed
apiRouter.use('/summary', summaryRoutes);
apiRouter.use('/energy-analytics', energyAnalyticsRoutes);
// Meter config commands (auth number, sleep mode, base URL, status)
const meterConfigRoutes = require('./meterProfile/meterConfigRoutes');
apiRouter.use('/meter-config', meterConfigRoutes);

// Also mount hardware command routes under /cb for frontend access
apiRouter.use('/meterMainsControl', hwMeterMainsControlRoutes);
apiRouter.use('/meterHeaterControl', hwMeterHeaterControlRoutes);
apiRouter.use('/meterMainsState', hwMeterMainsStateRoutes);
apiRouter.use('/meterHeaterState', hwMeterHeaterstateRoutes);
apiRouter.use('/meterSendSTSToken', hwMeterSendSTSTokenRoutes);
apiRouter.use('/meterReset', hwMeterResetRoutes);
apiRouter.use('/meterResetBLE', hwMeterResetBLERoutes);
apiRouter.use('/meterResetAuthNumber', hwMeterResetAuthNumbersRoutes);
apiRouter.use('/smsResponse', hwMeterResponseNumberRoutes);

// Fast meters-list endpoint (avoids slow JOINs in meterService)
const db = require('./config/db');
const { authenticateToken } = require('./admin/authMiddllware');
apiRouter.get('/meters-list', authenticateToken, (req, res) => {
  db.query(
    `SELECT mpr.DRN as id, mpr.DRN as drn, mpr.DRN as meterNo,
            CONCAT(mpr.Name, ' ', mpr.Surname) as customerName,
            mpr.City as area, mpr.Region as suburb, mpr.StreetName as street,
            mpr.SIMNumber as simNumber, mpr.TransformerDRN as transformer,
            mpr.tariff_type as tariffType,
            COALESCE(mlc.mains_state, '0') as mainsState
     FROM MeterProfileReal mpr
     LEFT JOIN (
       SELECT DRN, mains_state,
              ROW_NUMBER() OVER (PARTITION BY DRN ORDER BY date_time DESC) as rn
       FROM MeterLoadControl
       WHERE date_time >= NOW() - INTERVAL 7 DAY
     ) mlc ON mpr.DRN = mlc.DRN AND mlc.rn = 1
     ORDER BY mpr.DRN`,
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      const data = (results || []).map(m => ({
        ...m,
        status: m.mainsState === '1' ? 'Online' : 'Offline',
      }));
      // Split-meter classification; uncommissioned split meters are appended.
      require('./splitMeter/splitMeterService').decorateList(data, (drn) => ({ id: drn, drn, meterNo: drn,
        customerName: '(not commissioned)', area: null, suburb: null, street: null, simNumber: null, transformer: null,
        tariffType: null, mainsState: '0', status: 'Offline' }))
        .then((d) => res.json({ success: true, data: d }), (e) => res.status(500).json({ error: e.message }));
    }
  );
});

// Split meters (Indoor + Outdoor unit over PLC): classification and status.
const splitMeterRoutes = require('./splitMeter/splitMeterRoutes');
apiRouter.use('/split-meter', authenticateToken, splitMeterRoutes.platform);

// Mount all API routes under /cb prefix
// Local HSM agent channel. Mounted ahead of apiRouter so the agent's long-poll
// is not caught by that router's middleware chain. The agent dials in from the
// factory network; the cloud never dials out to the HSM.
const hsmAgentRoutes = require('./vending/hsmAgentRoutes');
app.use('/cb', hsmAgentRoutes);

app.use('/cb', apiRouter);

// Relay events (used by both hardware routes and API)
const relayEventsRoutes = require('./meter/relayEventsRoutes');

// ─── Hardware routes (ESP32 meters hit these directly via tech.gridx-meters.com) ───
// IMPORTANT: These must be mounted BEFORE root backward-compat routes because
// meterPercentageRoutes has router.use(authenticateToken) which intercepts all paths.
app.use('/meters', hwMeterTokenRoutes);
app.use('/createMeterToken', hwMeterTokenRoutes);
app.use('/meterPower', hwMeterPowerRoutes);
app.use('/meterEnergy', hwMeterEnergyRoutes);
app.use('/meterCellNetwork', hwMeterCellNetworkRoutes);
app.use('/meterSplitStatus', splitMeterRoutes.hardware);
app.use('/meterLoadControl', hwMeterLoadControlRoutes);
app.use('/meterSTSTokesInfo', hwMeterSTSTokesInfoRoutes);
app.use('/meterSendSTSToken', hwMeterSendSTSTokenRoutes);
app.use('/meterProfile', hwMeterProfileRoutes);
app.use('/systemUsers', hwSystemUsersRoutes);
app.use('/meterLocation', hwMeterLocationRoutes);
app.use('/meterNotification', hwMeterNotificationsRoutes);
app.use('/meterCaibration', hwMeterCalibrationRoutes);
app.use('/meterReset', hwMeterResetRoutes);
app.use('/meterResetBLE', hwMeterResetBLERoutes);
app.use('/meterResetAuthNumber', hwMeterResetAuthNumbersRoutes);
app.use('/meterMainsControl', hwMeterMainsControlRoutes);
app.use('/meterMainsState', hwMeterMainsStateRoutes);
app.use('/meterHeaterControl', hwMeterHeaterControlRoutes);
app.use('/meterHeaterState', hwMeterHeaterstateRoutes);
app.use('/transformer', hwTransformerRoutes);
app.use('/prepaidBilling', hwPrepaidBillingRoutes);
app.use('/postpaidBilling', hwPostpaidBillingConfigRoutes);
app.use('/tariff', hwMeterTariffRoutes);
app.use('/files', hwFilesRoute);
app.use('/credit', hwMeterCreditTransferRoutes);
app.use('/smsResponse', hwMeterResponseNumberRoutes);
app.use('/emergency', hwMeterEmergencyRoutes);
app.use('/tariffStatus', hwTariffUpdateStatusRoutes);
app.use('/meterRelayEvents/MeterLog', relayEventsRoutes);
app.use('/meterHealth/MeterLog', meterHealthRoutes);
app.use('/meterAuthorizedNumbers', authorizedNumbersRoutes);
app.use('/api/meters', hwRegistrationLimiter, hwMeterRegistrationRoutes);
app.post('/meter-validate/confirm', confirmValidation);

// Also mount at root for backward compatibility (direct access like api.gridx-meters.com)
app.use('/', getRoutes);
app.use('/', meterRoutes);
app.use('/', suburbEnergyRoute);
app.use('/', adminAuthRoutes);
app.use('/', notificationRoutes);
app.use('/', meterPercentageRoutes);
app.use('/finance', financialRoutes);
app.use('/finance', suburbFinance);
app.use('/settings', meterProfileRoutes);
app.use('/systemSettings', systemSettingsRoutes);
app.use('/api/meter', meterBillingRoutes);
app.use('/api/billing', billingNotificationRoutes);
app.use('/meter-registration', meterRegistrationRoutes);
app.use('/customer', customerAuthRoutes);
app.use('/customer', meterValidationRoutes);
app.use('/customer', customerMeterRoutes.customer);

// Relay events API (receives relay logs from maintenance app)
app.use('/api/v1/relay-events', relayEventsRoutes);

// Meter health API (dashboard reads health data)
app.use('/api/v1/meter-health', meterHealthRoutes);

// OTA firmware serving (ESP32 polls these over GSM HTTP)
if (otaRoutes) {
  app.use('/files', otaRoutes);
  app.use('/api/ota', otaRoutes);
}

// Import and initialize cron jobs
try {
  require('./services/billingNotificationCron');
} catch (err) {
  console.warn('Billing notification cron skipped:', err.message);
}

try {
  require('./notifications/timeInterval');
} catch (err) {
  console.warn('Offline detection cron skipped:', err.message);
}

// Initialize summary worker (pre-computed dashboard tables)
try {
  require('./services/summaryWorker').init();
} catch (err) {
  console.warn('Summary worker skipped:', err.message);
}

// Global error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Bad request, invalid JSON' });
  }
  res.status(500).json({ error: 'An unexpected error occurred' });
});

module.exports = app;
