import type { BookCategory } from '../catalog/book.js';
import type { SelectedFilters } from './search-filters-panel.js';
import { createDefaultSnapshot, type SearchSnapshot, type CategoryState } from './search-state.js';
import { validateSnapshot } from './search-state-url.js';

export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

export const SNAPSHOT_KEY = 'bookstore-app:search-state:v1';
export const LEGACY_PREFIX = 'bookstore-app:filters:';

export function acquireStorage(): StorageLike | undefined {
  try {
    const browser = globalThis as unknown as { window?: { localStorage: StorageLike } };
    if (!browser.window) return undefined;
    const storage = browser.window.localStorage;
    return storage as StorageLike;
  } catch { return undefined; }
}

export function readSnapshot(storage: StorageLike | undefined): SearchSnapshot | undefined {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(SNAPSHOT_KEY);
    if (!raw) return undefined;
    const value: unknown = JSON.parse(raw);
    return validateSnapshot(value) ? value : undefined;
  } catch { return undefined; }
}

export function snapshotKeyPresent(storage: StorageLike | undefined): boolean {
  if (!storage) return false;
  try { return storage.getItem(SNAPSHOT_KEY) !== null; } catch { return false; }
}

export function writeSnapshot(storage: StorageLike | undefined, snapshot: SearchSnapshot): boolean {
  if (!storage || !validateSnapshot(snapshot)) return false;
  try { storage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot)); return readSnapshot(storage) !== undefined && JSON.stringify(readSnapshot(storage)) === JSON.stringify(snapshot); }
  catch { return false; }
}

export function selectedToCategoryState(filters: SelectedFilters): CategoryState {
  return {
    formats: filters.format ? [...filters.format] : [],
    languages: filters.language ? [...filters.language] : [],
    publicationDate: filters.publicationDate ?? null,
    minRating: filters.minRating ?? null,
    sort: filters.sort ?? 'relevance',
  };
}

export function readLegacySnapshot(storage: StorageLike | undefined): SearchSnapshot | undefined {
  if (!storage) return undefined;
  const snapshot = createDefaultSnapshot();
  let found = false;
  const allowedFormats = ['hardcover', 'paperback', 'ebook', 'audiobook'];
  const allowedLanguages = ['english', 'spanish', 'french', 'german'];
  const allowedDates = ['last-30-days', 'last-6-months', 'last-year'];
  const allowedSorts = ['price-high-to-low', 'price-low-to-high', 'rating-high-to-low', 'publication-date-newest', 'publication-date-oldest', 'relevance'];

  const readValues = (value: unknown, allowed: readonly string[]): string[] | undefined => {
    if (value === undefined) return [];
    const values = typeof value === 'string' ? [value] : value;
    if (!Array.isArray(values) || !values.every((item) => typeof item === 'string' && allowed.includes(item))) return undefined;
    return [...new Set(values)];
  };

  for (const category of ['fiction', 'non-fiction'] as BookCategory[]) {
    try {
      const raw = storage.getItem(LEGACY_PREFIX + category);
      if (!raw) continue;
      const value: unknown = JSON.parse(raw);
      if (typeof value !== 'object' || value === null || Array.isArray(value)) continue;
      const obj = value as Record<string, unknown>;
      const allowedKeys = new Set(['format', 'language', 'publicationDate', 'minRating', 'sort']);
      if (Object.keys(obj).some((key) => !allowedKeys.has(key))) continue;

      const formats = readValues(obj.format, allowedFormats);
      const languages = readValues(obj.language, allowedLanguages);
      const publicationDate = obj.publicationDate;
      const minRating = obj.minRating;
      const sort = obj.sort;
      if (formats === undefined || languages === undefined
        || (publicationDate !== undefined && (typeof publicationDate !== 'string' || !allowedDates.includes(publicationDate)))
        || (minRating !== undefined && minRating !== 3 && minRating !== 4)
        || (sort !== undefined && (typeof sort !== 'string' || !allowedSorts.includes(sort)))) continue;

      snapshot.categories[category] = {
        formats: formats as CategoryState['formats'],
        languages: languages as CategoryState['languages'],
        publicationDate: (publicationDate ?? null) as CategoryState['publicationDate'],
        minRating: (minRating ?? null) as CategoryState['minRating'],
        sort: (sort ?? 'relevance') as CategoryState['sort'],
      };
      found = true;
    } catch { continue; }
  }
  return found ? snapshot : undefined;
}
