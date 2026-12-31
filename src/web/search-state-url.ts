import type { BookCategory, BookFormat, BookLanguage } from '../catalog/book.js';
import type { MinRating, PublicationDateWindow, SortOption } from '../catalog/filter-catalog.js';
import { createDefaultSnapshot, type CategoryState, type SearchSnapshot } from './search-state.js';

export type SnapshotClassification = 'absent' | 'valid' | 'malformed';

const formats: BookFormat[] = ['hardcover', 'paperback', 'ebook', 'audiobook'];
const languages: BookLanguage[] = ['english', 'spanish', 'french', 'german'];
const dates: PublicationDateWindow[] = ['last-30-days', 'last-6-months', 'last-year'];
const sorts: SortOption[] = ['price-high-to-low', 'price-low-to-high', 'rating-high-to-low', 'publication-date-newest', 'publication-date-oldest', 'relevance'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateArray(value: unknown, allowed: readonly string[], field: string): boolean {
  return Array.isArray(value) && value.length <= 4 && value.every((item) => typeof item === 'string' && allowed.includes(item))
    && new Set(value).size === value.length;
}

function validateCategory(value: unknown): value is CategoryState {
  if (!isRecord(value) || Object.keys(value).length !== 5) return false;
  if (!validateArray(value.formats, formats, 'formats') || !validateArray(value.languages, languages, 'languages')) return false;
  if (value.publicationDate !== null && !dates.includes(value.publicationDate as PublicationDateWindow)) return false;
  if (value.minRating !== null && value.minRating !== 3 && value.minRating !== 4) return false;
  if (!sorts.includes(value.sort as SortOption)) return false;
  return true;
}

export function validateSnapshot(value: unknown): value is SearchSnapshot {
  if (!isRecord(value) || Object.keys(value).length !== 5) return false;
  if (value.version !== 1 || (value.active !== 'fiction' && value.active !== 'non-fiction')) return false;
  if (value.limit !== 5 || typeof value.page !== 'number' || !Number.isSafeInteger(value.page) || value.page < 1) return false;
  if (!isRecord(value.categories) || Object.keys(value.categories).length !== 2) return false;
  return validateCategory(value.categories.fiction) && validateCategory(value.categories['non-fiction']);
}

export function encodeSnapshot(snapshot: SearchSnapshot): string {
  if (!validateSnapshot(snapshot)) throw new Error('Invalid snapshot');
  const canonical: SearchSnapshot = JSON.parse(JSON.stringify(snapshot)) as SearchSnapshot;
  canonical.categories.fiction.formats.sort((a, b) => formats.indexOf(a) - formats.indexOf(b));
  canonical.categories.fiction.languages.sort((a, b) => languages.indexOf(a) - languages.indexOf(b));
  canonical.categories['non-fiction'].formats.sort((a, b) => formats.indexOf(a) - formats.indexOf(b));
  canonical.categories['non-fiction'].languages.sort((a, b) => languages.indexOf(a) - languages.indexOf(b));
  return JSON.stringify(canonical);
}

export function classifyAndParseUrl(url: URL): { classification: SnapshotClassification; snapshot: SearchSnapshot } {
  const raw = url.href;
  if (raw.length > 0 && raw.indexOf('bs=') >= 0) {
    // URLSearchParams is used only after strict percent/UTF-8 checks on the raw query.
  }
  let rawQuery: string;
  try { rawQuery = url.search.startsWith('?') ? url.search.slice(1) : ''; } catch { return { classification: 'malformed', snapshot: createDefaultSnapshot() }; }
  const parts = rawQuery === '' ? [] : rawQuery.split('&');
  const bsParts = parts.filter((part) => {
    const name = part.split('=', 1)[0];
    try {
      if (!/^(?:[A-Za-z0-9_.~-]|%[0-9A-Fa-f]{2})*$/.test(name)) return false;
      return decodeURIComponent(name.replace(/\+/g, ' ')) === 'bs';
    } catch { return false; }
  });
  if (bsParts.length === 0) return { classification: 'absent', snapshot: createDefaultSnapshot() };
  if (bsParts.length !== 1) return { classification: 'malformed', snapshot: createDefaultSnapshot() };
  const encoded = bsParts[0].slice(bsParts[0].indexOf('=') + 1);
  if (encoded.length > 2048 || /%(?![0-9A-Fa-f]{2})/.test(encoded)) return { classification: 'malformed', snapshot: createDefaultSnapshot() };
  try {
    if (/[\uD800-\uDFFF]/.test(decodeURIComponent(encoded))) return { classification: 'malformed', snapshot: createDefaultSnapshot() };
    const decoded = decodeURIComponent(encoded);
    if (decoded.length > 2048) return { classification: 'malformed', snapshot: createDefaultSnapshot() };
    const value: unknown = JSON.parse(decoded);
    if (validateSnapshot(value)) {
      const normalized = JSON.parse(encodeSnapshot(value)) as SearchSnapshot;
      return { classification: 'valid', snapshot: normalized };
    }
    return { classification: 'malformed', snapshot: createDefaultSnapshot() };
  } catch { return { classification: 'malformed', snapshot: createDefaultSnapshot() }; }
}

export function replaceBsUrl(currentUrl: URL, snapshot: SearchSnapshot): URL {
  if (!validateSnapshot(snapshot)) throw new Error('Invalid snapshot');
  const rawQuery = currentUrl.search.startsWith('?') ? currentUrl.search.slice(1) : '';
  const parts = rawQuery === '' ? [] : rawQuery.split('&');
  const kept = parts.filter((part) => {
    const name = part.split('=', 1)[0];
    try { return decodeURIComponent(name.replace(/\+/g, ' ')) !== 'bs'; } catch { return true; }
  });
  kept.push(`bs=${encodeURIComponent(encodeSnapshot(snapshot))}`);
  const next = new URL(currentUrl.toString());
  next.search = kept.length ? `?${kept.join('&')}` : '';
  return next;
}
