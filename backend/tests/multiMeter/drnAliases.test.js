const aliases = require('../../lib/drnAliases');

function fakeRes() {
  return { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
}

describe('retired DRNs (MeterDrnAliases)', () => {
  afterEach(() => aliases._setQueryForTest(null));

  test('a retired DRN resolves to the current DRN and is refused with 410', async () => {
    aliases._setQueryForTest(async () => [{ old_drn: '0000129999363', new_drn: '0260129999363' }]);
    expect(await aliases.retiredTarget('0000129999363')).toBe('0260129999363');
    const res = fakeRes();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await aliases.refuseRetired(res, '0000129999363', 'split report')).toBe(true);
    warn.mockRestore();
    expect(res.code).toBe(410);
    expect(res.body).toMatchObject({ ok: 0, err: 'drn_retired', drn: '0260129999363' });
  });

  test('the new DRN and unrelated meters are not affected', async () => {
    aliases._setQueryForTest(async () => [{ old_drn: '0000129999363', new_drn: '0260129999363' }]);
    for (const d of ['0260129999363', '0260028360642', '0000129999371']) {
      const res = fakeRes();
      expect(await aliases.refuseRetired(res, d, 'split report')).toBe(false);
      expect(res.code).toBe(0);
    }
  });

  test('missing table (migration not yet run) means nothing is retired', async () => {
    aliases._setQueryForTest(async () => { const e = new Error('no table'); e.code = 'ER_NO_SUCH_TABLE'; throw e; });
    expect(await aliases.retiredTarget('0000129999363')).toBeNull();
  });

  test('other database errors are not swallowed', async () => {
    aliases._setQueryForTest(async () => { throw new Error('connection lost'); });
    await expect(aliases.retiredTarget('0000129999363')).rejects.toThrow('connection lost');
  });

  test('lookups are cached', async () => {
    const fn = jest.fn(async () => []);
    aliases._setQueryForTest(fn);
    await aliases.retiredTarget('0260129999363');
    await aliases.retiredTarget('0260129999363');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
