// Pure rule tests for services/geyserNudgeService.decide (no database).
jest.mock('../../config/db', () => ({ query: jest.fn() }));
const { decide, decideCutoff, autoOffNotice } = require('../../services/geyserNudgeService');

const at = (h, m) => new Date(2026, 11, 27, h, m, 0);           // local time
const MIN = 60000;
function meter(now, over) {
  return Object.assign({ drn: '0260129999363', geyserOn: true, stateAtMs: now.getTime() - 2 * MIN, onSinceMs: null,
    mode: 'manual', creditKwh: 40, powerW: null }, over || {});
}
const kinds = (r) => r.map((n) => n.kind).sort();

describe('geyser reminders', () => {
  test('nothing when the geyser is off, the state is stale, or a timer/schedule runs it', () => {
    const now = at(14, 0);
    expect(decide(meter(now, { geyserOn: false, creditKwh: 2 }), now)).toEqual([]);
    expect(decide(meter(now, { stateAtMs: now.getTime() - 40 * MIN, creditKwh: 2 }), now)).toEqual([]);
    expect(decide(meter(now, { mode: 'schedule', creditKwh: 2 }), now)).toEqual([]);
    expect(decide(meter(now, { mode: 'timer', creditKwh: 2 }), now)).toEqual([]);
  });

  test('low credit while on asks to turn it off, with TURN OFF metadata', () => {
    const now = at(14, 0);
    const [n] = decide(meter(now, { creditKwh: 8.24 }), now);
    expect(n.kind).toBe('low_credit');
    expect(n.body).toContain('8.2 kWh');
    expect(n.body).not.toMatch(/lasts about/);                      // no power reading: no estimate
    expect(n.meta).toMatchObject({ drn: '0260129999363', state: 1, kind: 'low_credit' });
  });

  test('critical credit with a current load gives a run-out estimate', () => {
    const now = at(14, 0);
    const [n] = decide(meter(now, { creditKwh: 3, powerW: 3000 }), now);
    expect(n.kind).toBe('low_credit_critical');
    expect(n.body).toContain('lasts about 1 h');
  });

  test('hot water after 90 min, still on after 3 h, only from a recorded switch', () => {
    const now = at(14, 0);
    expect(decide(meter(now, { onSinceMs: now.getTime() - 60 * MIN }), now)).toEqual([]);
    expect(kinds(decide(meter(now, { onSinceMs: now.getTime() - 95 * MIN }), now))).toEqual(['hot_water']);
    expect(kinds(decide(meter(now, { onSinceMs: now.getTime() - 200 * MIN }), now))).toEqual(['still_on']);
    expect(decide(meter(now, { onSinceMs: null }), now)).toEqual([]);   // unknown start: no duration reminder
  });

  test('bedtime reminder at 22:00 once per day, not for a geyser just switched on', () => {
    const now = at(22, 10);
    const [n] = decide(meter(now, { onSinceMs: now.getTime() - 30 * MIN }), now);
    expect(n.kind).toBe('bedtime');
    expect(n.sourceEventId).toBe('geyser_nudge:bedtime:0260129999363:2026-12-27');
    expect(decide(meter(now, { onSinceMs: now.getTime() - 5 * MIN }), now)).toEqual([]);
    expect(decide(meter(at(21, 50), { onSinceMs: now.getTime() - 30 * MIN }), at(21, 50))).toEqual([]);
  });

  test('the same ON episode gives the same event id (sent once); a new episode a new one', () => {
    const now = at(14, 0), later = at(14, 30);
    const since = now.getTime() - 100 * MIN;
    const a = decide(meter(now, { onSinceMs: since, creditKwh: 8 }), now);
    const b = decide(meter(later, { stateAtMs: later.getTime(), onSinceMs: since, creditKwh: 7 }), later);
    expect(a.find((n) => n.kind === 'low_credit').sourceEventId).toBe(b.find((n) => n.kind === 'low_credit').sourceEventId);
    const c = decide(meter(later, { stateAtMs: later.getTime(), onSinceMs: later.getTime() - 95 * MIN }), later);
    expect(c[0].sourceEventId).not.toBe(a.find((n) => n.kind === 'hot_water').sourceEventId);
  });

  test('meter cut-off event becomes a clear notice, once per event', () => {
    const n = autoOffNotice('0260129999363', { id: 77, detail: 'credit 1.94 kWh below 2.0 kWh: geyser switched OFF to save units' });
    expect(n.title).toBe('Geyser switched off to save your units');
    expect(n.body).toContain('below 2.0 kWh (1.9 kWh left)');
    expect(n.sourceEventId).toBe('geyser_auto_off:0260129999363:77');
    expect(n.meta).toEqual({ drn: '0260129999363', kind: 'auto_off', eventId: 77 });
    expect(autoOffNotice('0260129999363', { id: 78, detail: 'odd' }).body).toContain('below the low-credit level');
  });

  describe('standard-meter 2 kWh cut-off', () => {
    const now = at(14, 0), t = now.getTime();
    const std = (over) => Object.assign({ geyserOn: true, stateAtMs: t - 3 * MIN, creditKwh: 1.8, creditAtMs: t - 10 * MIN,
      lastCutAtMs: null, lastUserOnAtMs: null }, over || {});

    test('cuts off below 2 kWh with current readings', () => {
      expect(decideCutoff(std(), now)).toEqual({ cut: true, why: 'credit 1.80 kWh below 2.0 kWh' });
    });
    test('never acts on old or missing readings, or above the cut-off', () => {
      expect(decideCutoff(std({ geyserOn: false }), now).cut).toBe(false);
      expect(decideCutoff(std({ stateAtMs: t - 40 * MIN }), now).cut).toBe(false);
      expect(decideCutoff(std({ creditAtMs: t - 2 * 3600 * 1000 }), now).cut).toBe(false);
      expect(decideCutoff(std({ creditKwh: null }), now).cut).toBe(false);
      expect(decideCutoff(std({ creditKwh: 2.0 }), now).cut).toBe(false);
    });
    test('at most one cut-off per 30 min; a customer ON after it is respected', () => {
      expect(decideCutoff(std({ lastCutAtMs: t - 10 * MIN }), now).cut).toBe(false);
      expect(decideCutoff(std({ lastCutAtMs: t - 60 * MIN }), now).cut).toBe(true);           // came back on (schedule): cut again
      expect(decideCutoff(std({ lastCutAtMs: t - 60 * MIN, lastUserOnAtMs: t - 40 * MIN }), now))
        .toEqual({ cut: false, why: 'customer switched it on after the cut-off' });
      expect(decideCutoff(std({ lastCutAtMs: t - 60 * MIN, lastUserOnAtMs: t - 90 * MIN }), now).cut).toBe(true);   // ON was before the cut
      expect(decideCutoff(std({ lastUserOnAtMs: t - 13 * 3600 * 1000 }), now).cut).toBe(true);  // override expires
    });
  });
});
