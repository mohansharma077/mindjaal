import { migrateSave } from '../src/state/store';

describe('save migration', () => {
  it('v2 → v3 keeps the balance under its new name and drops the language setting', () => {
    const old = { dhaage: 42, solved: { '1': { tries: 1 } }, settings: { sound: true, language: 'hi' }, introsSeen: [1] };
    const s = migrateSave(old, 2) as Record<string, unknown>;
    expect(s.threads).toBe(42);
    expect(s.dhaage).toBeUndefined();
    expect(s.settings).toEqual({ sound: true });
    expect(s.solved).toEqual({ '1': { tries: 1 } });
  });

  it('an old balance wins over a default one written by an interrupted upgrade', () => {
    const s = migrateSave({ dhaage: 42, threads: 5 }, 2) as Record<string, unknown>;
    expect(s.threads).toBe(42);
  });

  it('v1 saves also get introsSeen, and nothing throws on an empty save', () => {
    const s = migrateSave({ dhaage: 3, solved: { '1': { tries: 2 }, '12': { tries: 1 } } }, 1);
    expect(s.introsSeen).toEqual(expect.arrayContaining([1]));
    expect(() => migrateSave(undefined, 0)).not.toThrow();
  });
});
