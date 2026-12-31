import { readLegacySnapshot, readSnapshot, snapshotKeyPresent, writeSnapshot, type StorageLike } from '../../src/web/search-state-storage.js';
import { createDefaultSnapshot } from '../../src/web/search-state.js';

class MemoryStorage implements StorageLike {
  values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.has(key) ? this.values.get(key)! : null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe('complete snapshot storage', () => {
  it('writes and read-back validates a complete snapshot', () => {
    const storage = new MemoryStorage();
    const snapshot = createDefaultSnapshot();
    snapshot.active = 'non-fiction';
    expect(writeSnapshot(storage, snapshot)).toBe(true);
    expect(readSnapshot(storage)?.active).toBe('non-fiction');
  });

  it('uses no mixed legacy fields for corrupt versioned data', () => {
    const storage = new MemoryStorage();
    storage.setItem('bookstore-app:search-state:v1', '{bad');
    storage.setItem('bookstore-app:filters:fiction', JSON.stringify({ format: 'hardcover' }));
    expect(snapshotKeyPresent(storage)).toBe(true);
    expect(readSnapshot(storage)).toBeUndefined();
  });

  it.each([
    { format: 42, minRating: 4 },
    { format: ['hardcover', 42], minRating: 4 },
    { language: null, minRating: 3 },
    { publicationDate: 30, minRating: 4 },
    { minRating: '4', format: 'paperback' },
    { sort: null, minRating: 3 },
  ])('discards a malformed legacy category as a whole: %o', (malformed) => {
    const storage = new MemoryStorage();
    storage.setItem('bookstore-app:filters:fiction', JSON.stringify(malformed));
    storage.setItem('bookstore-app:filters:non-fiction', JSON.stringify({ language: 'spanish', minRating: 3 }));

    const snapshot = readLegacySnapshot(storage);
    expect(snapshot?.categories.fiction).toEqual(createDefaultSnapshot().categories.fiction);
    expect(snapshot?.categories['non-fiction']).toMatchObject({ languages: ['spanish'], minRating: 3 });
  });

  it('migrates independently valid legacy categories without deleting keys', () => {
    const storage = new MemoryStorage();
    storage.setItem('bookstore-app:filters:fiction', JSON.stringify({ format: 'hardcover', minRating: 4 }));
    storage.setItem('bookstore-app:filters:non-fiction', JSON.stringify({ language: 'klingon' }));
    const snapshot = readLegacySnapshot(storage);
    expect(snapshot?.categories.fiction.formats).toEqual(['hardcover']);
    expect(snapshot?.categories.fiction.minRating).toBe(4);
    expect(snapshot?.categories['non-fiction'].languages).toEqual([]);
    expect(storage.getItem('bookstore-app:filters:fiction')).not.toBeNull();
  });
});
