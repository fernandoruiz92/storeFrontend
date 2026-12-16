import { LocalStorageAdapter } from '@infrastructure/local-storage.adapter';

describe('LocalStorageAdapter', () => {
  it('saves, loads and removes JSON values', () => {
    const adapter = new LocalStorageAdapter();
    adapter.save('k', { a: 1 });
    expect(window.localStorage.getItem('k')).toBe('{"a":1}');
    expect(adapter.load('k')).toEqual({ a: 1 });
    adapter.remove('k');
    expect(adapter.load('k')).toBeUndefined();
  });

  it('returns undefined for missing keys and corrupt JSON', () => {
    const adapter = new LocalStorageAdapter();
    expect(adapter.load('missing')).toBeUndefined();
    window.localStorage.setItem('bad', '{not json');
    expect(adapter.load('bad')).toBeUndefined();
  });

  it('tolerates storage that is not available', () => {
    const adapter = new LocalStorageAdapter(() => undefined);
    expect(() => adapter.save('k', 1)).not.toThrow();
    expect(adapter.load('k')).toBeUndefined();
    expect(() => adapter.remove('k')).not.toThrow();
  });

  it('tolerates storage that throws on access', () => {
    const adapter = new LocalStorageAdapter(() => {
      throw new Error('SecurityError');
    });
    expect(adapter.load('k')).toBeUndefined();
    expect(() => adapter.save('k', 1)).not.toThrow();
    expect(() => adapter.remove('k')).not.toThrow();
  });
});
