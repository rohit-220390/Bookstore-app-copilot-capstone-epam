import { classifyAndParseUrl, encodeSnapshot, replaceBsUrl, validateSnapshot } from '../../src/web/search-state-url.js';
import { createDefaultSnapshot } from '../../src/web/search-state.js';

describe('complete search snapshot URL codec', () => {
  it('round-trips a canonical complete snapshot', () => {
    const snapshot = createDefaultSnapshot();
    snapshot.active = 'non-fiction';
    snapshot.categories['non-fiction'].formats = ['paperback', 'hardcover'];
    snapshot.categories['non-fiction'].minRating = 4;
    snapshot.page = 2;
    const json = encodeSnapshot(snapshot);
    const url = new URL(`https://example.test/books?keep=1&keep=2#details`);
    const replaced = replaceBsUrl(url, JSON.parse(json));
    expect(replaced.searchParams.getAll('keep')).toEqual(['1', '2']);
    expect(replaced.hash).toBe('#details');
    expect(classifyAndParseUrl(replaced).classification).toBe('valid');
  });

  it('distinguishes absent and malformed bs and rejects duplicates', () => {
    expect(classifyAndParseUrl(new URL('https://example.test/books')).classification).toBe('absent');
    expect(classifyAndParseUrl(new URL('https://example.test/books?bs=%zz')).classification).toBe('malformed');
    expect(classifyAndParseUrl(new URL('https://example.test/books?bs=a&bs=b')).classification).toBe('malformed');
  });

  it('rejects invalid whole snapshots', () => {
    const snapshot = createDefaultSnapshot();
    expect(validateSnapshot(snapshot)).toBe(true);
    expect(validateSnapshot({ ...snapshot, limit: 20 })).toBe(false);
  });

  it('preserves raw unrelated query components and fragment', () => {
    const snapshot = createDefaultSnapshot();
    const url = new URL('https://example.test/books?a=%7E&a=2&x=%2F#part');
    const replaced = replaceBsUrl(url, snapshot);
    expect(replaced.search).toContain('a=%7E&a=2&x=%2F');
    expect(replaced.hash).toBe('#part');
  });
});
