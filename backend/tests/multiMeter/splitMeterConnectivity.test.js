// Split-meter connectivity status: decided from the age of the last report
// that reached the backend (heartbeat timeout), never from local PLC state alone.
const svc = require('../../splitMeter/splitMeterService');

const ago = (s) => new Date(Date.now() - s * 1000);

describe('split meter connectivity status', () => {
  test('no report yet -> UNKNOWN / No Recent Telemetry', () => {
    expect(svc.connectivity(null).status).toBe('UNKNOWN');
    expect(svc.connectivity({ indoor_last_seen: null }).label).toBe('No Recent Telemetry');
  });
  test('recent report with PLC session -> ONLINE', () => {
    const c = svc.connectivity({ indoor_last_seen: ago(300), plc_session_up: 1, creg: 1 });
    expect(c.status).toBe('ONLINE');
    expect(c.heartbeatTimeoutS).toBe(svc.INDOOR_ONLINE_S);
  });
  test('recent report but no PLC session -> PLC_DISCONNECTED (not ONLINE)', () => {
    const c = svc.connectivity({ indoor_last_seen: ago(300), plc_session_up: 0, plc_mains_tx: 0, creg: 1 });
    expect(c.status).toBe('PLC_DISCONNECTED');
    expect(c.reason).toMatch(/transmit is disabled/);
  });
  test('reports stopped, modem was registered -> CLOUD_CONNECTION_LOST', () => {
    expect(svc.connectivity({ indoor_last_seen: ago(svc.INDOOR_ONLINE_S + 60), plc_session_up: 1, creg: 1 }).status)
      .toBe('CLOUD_CONNECTION_LOST');
  });
  test('reports stopped, modem was not registered -> GSM_DISCONNECTED', () => {
    expect(svc.connectivity({ indoor_last_seen: ago(3600), creg: 2 }).status).toBe('GSM_DISCONNECTED');
  });
  test('silent for more than 24 h -> OFFLINE', () => {
    expect(svc.connectivity({ indoor_last_seen: ago(25 * 3600), creg: 1 }).status).toBe('OFFLINE');
  });
  test('the timeout boundary is inclusive', () => {
    expect(svc.connectivity({ indoor_last_seen: ago(svc.INDOOR_ONLINE_S - 2), plc_session_up: 1 }).status).toBe('ONLINE');
  });
});
