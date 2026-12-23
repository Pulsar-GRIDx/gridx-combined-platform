const drn = require('../../lib/drn');

describe('GRIDx DRN helpers', () => {
  test('known production DRNs pass (0260 + Luhn)', () => {
    for (const d of ['0260028359123', '0260060135803', '0260028360642', '0260060136363', '0260066545641']) {
      expect(drn.check(d)).toMatchObject({ valid: true, gridx: true, luhnOk: true });
    }
  });
  test('the bench split meter built with manufacturer code 0 is flagged, not GRIDx', () => {
    const c = drn.check('0000129999363');
    expect(c.luhnOk).toBe(true);
    expect(c.gridx).toBe(false);
    expect(c.valid).toBe(false);
  });
  test('wrong check digit is rejected', () => {
    expect(drn.check('0260028359124').luhnOk).toBe(false);
  });
  test('derivation matches the firmware: low 3 MAC bytes as serial', () => {
    // Indoor GXI-B81F3FC65D00 -> serial 0xC65D00 = 12999936
    expect(drn.fromMac('B8:1F:3F:C6:5D:00', '0000')).toBe('0000129999363');
    expect(drn.fromMac('B8:1F:3F:C6:5D:00')).toBe('0260129999363');
  });
  test('bad input', () => {
    expect(drn.check('12345').valid).toBe(false);
    expect(() => drn.build('260', 1)).toThrow();
  });
});
