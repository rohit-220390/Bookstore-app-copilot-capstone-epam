import { readSnapshot, type StorageLike } from '../../src/web/search-state-storage.js';
import { createDefaultSnapshot, type SearchSnapshot } from '../../src/web/search-state.js';
import { classifyAndParseUrl, replaceBsUrl } from '../../src/web/search-state-url.js';
import { reconcileSnapshot } from '../../src/web/search-state-reconciliation.js';

class MemoryStorage implements StorageLike {
  values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function changedSnapshot(): SearchSnapshot {
  const snapshot = createDefaultSnapshot();
  snapshot.active = 'non-fiction';
  snapshot.categories['non-fiction'].formats = ['hardcover'];
  return snapshot;
}

describe('search-state durability reconciliation', () => {
  it('warns when URL update fails and a stale valid URL outranks a successful storage write', () => {
    const storage = new MemoryStorage();
    const stale = createDefaultSnapshot();
    let actualUrl = replaceBsUrl(new URL('https://example.test/books'), stale);
    const current = changedSnapshot();

    const durable = reconcileSnapshot(current, storage, () => actualUrl, () => {
      throw new Error('history unavailable');
    });

    expect(durable).toBe(false);
    expect(classifyAndParseUrl(actualUrl).snapshot).toEqual(stale);
    expect(readSnapshot(storage)).toEqual(current);
  });

  it('retries from current memory and clears the warning after URL recovery', () => {
    const storage = new MemoryStorage();
    const stale = createDefaultSnapshot();
    const current = changedSnapshot();
    let actualUrl = replaceBsUrl(new URL('https://example.test/books'), stale);
    let historyAvailable = false;
    const writeUrl = (next: URL): void => {
      if (!historyAvailable) throw new Error('history unavailable');
      actualUrl = next;
    };

    expect(reconcileSnapshot(current, storage, () => actualUrl, writeUrl)).toBe(false);
    historyAvailable = true;
    expect(reconcileSnapshot(current, storage, () => actualUrl, writeUrl)).toBe(true);
    expect(classifyAndParseUrl(actualUrl).snapshot).toEqual(current);
    expect(readSnapshot(storage)).toEqual(current);
  });

  it('clears the warning only after absent-URL storage is read back identically', () => {
    const current = changedSnapshot();
    const storage = new MemoryStorage();
    let actualUrl = new URL('https://example.test/books?campaign=a');
    const historyUnavailable = (): void => { throw new Error('history unavailable'); };

    expect(reconcileSnapshot(current, storage, () => actualUrl, historyUnavailable)).toBe(true);
    expect(classifyAndParseUrl(actualUrl).classification).toBe('absent');
    expect(readSnapshot(storage)).toEqual(current);

    const storageWithoutReadBack: StorageLike = {
      getItem: () => null,
      setItem: () => undefined,
    };
    expect(reconcileSnapshot(current, storageWithoutReadBack, () => actualUrl, historyUnavailable)).toBe(false);
  });
});
