import type { Book, BookCategory, BookFormat, BookLanguage } from '../../src/catalog/book.js';
import type { MinRating, SortOption } from '../../src/catalog/filter-catalog.js';
import { parsePagination, searchBooks } from '../../src/search/query-builder.js';

const NOW = new Date('2026-06-15T00:00:00.000Z');

const catalog: Book[] = [
  { id: '1', title: 'Fiction Hardcover EN Recent', category: 'fiction', format: 'hardcover', language: 'english', publicationDate: '2026-06-01T00:00:00.000Z', averageRating: 4.5, price: 24.99 },
  { id: '2', title: 'Fiction Paperback ES Old', category: 'fiction', format: 'paperback', language: 'spanish', publicationDate: '2020-01-01T00:00:00.000Z', averageRating: 3.0, price: 14.99 },
  { id: '3', title: 'Non-Fiction Hardcover EN Recent', category: 'non-fiction', format: 'hardcover', language: 'english', publicationDate: '2026-06-01T00:00:00.000Z', averageRating: 4.8, price: 34.99 },
  { id: '4', title: 'Non-Fiction Ebook FR Old Low Rating', category: 'non-fiction', format: 'ebook', language: 'french', publicationDate: '2020-01-01T00:00:00.000Z', averageRating: 2.0, price: 9.99 },
  { id: '5', title: 'Non-Fiction Hardcover EN Recent Low Rating', category: 'non-fiction', format: 'hardcover', language: 'english', publicationDate: '2026-06-02T00:00:00.000Z', averageRating: 3.2, price: 29.99 },
];

describe('parsePagination', () => {
  it('defaults to page 1, limit 5 when omitted', () => {
    expect(parsePagination(undefined, undefined)).toEqual({ page: 1, limit: 5 });
  });

  it('rejects a limit above 100', () => {
    expect(() => parsePagination('1', '500')).toThrow('Limit must be');
  });

  it('throws on a non-integer or non-positive page', () => {
    expect(() => parsePagination('0', '10')).toThrow('Invalid page');
    expect(() => parsePagination('1.5', '10')).toThrow('Invalid page');
  });

  it('throws on a non-integer or non-positive limit', () => {
    expect(() => parsePagination('1', '0')).toThrow('Invalid limit');
    expect(() => parsePagination('1', 'abc')).toThrow('Invalid limit');
  });
});

describe('searchBooks', () => {
  it('filters by category only', () => {
    const result = searchBooks(catalog, { category: 'non-fiction' }, { page: 1, limit: 20 }, NOW);
    expect(result.total).toBe(3);
    expect(result.items.map((b) => b.id)).toEqual(['3', '4', '5']);
  });

  it('filters by format within a category', () => {
    const result = searchBooks(catalog, { category: 'non-fiction', format: ['ebook'] }, { page: 1, limit: 20 }, NOW);
    expect(result.items.map((b) => b.id)).toEqual(['4']);
  });

  it('filters by language within a category', () => {
    const result = searchBooks(catalog, { category: 'fiction', language: ['spanish'] }, { page: 1, limit: 20 }, NOW);
    expect(result.items.map((b) => b.id)).toEqual(['2']);
  });

  it('filters by publicationDate window', () => {
    const result = searchBooks(
      catalog,
      { category: 'non-fiction', publicationDate: 'last-30-days' },
      { page: 1, limit: 20 },
      NOW,
    );
    expect(result.items.map((b) => b.id)).toEqual(['3', '5']);
  });

  it('includes ratings at or above the 4-star threshold', () => {
    const result = searchBooks(catalog, { category: 'non-fiction', minRating: 4 }, { page: 1, limit: 20 }, NOW);
    expect(result.items.map((b) => b.id)).toEqual(['3']);
    expect(result.total).toBe(1);
  });

  it('includes higher-rated books in the cumulative 3-star threshold', () => {
    // id '3' is rated 4.8 and must match both 3+ and 4+.
    const result = searchBooks(catalog, { category: 'non-fiction', minRating: 3 }, { page: 1, limit: 20 }, NOW);
    expect(result.items.map((b) => b.id)).toEqual(['3', '5']);
    expect(result.total).toBe(2);
  });

  it('combines multiple filters', () => {
    const result = searchBooks(
      catalog,
      { category: 'non-fiction', format: ['hardcover'], minRating: 3 },
      { page: 1, limit: 20 },
      NOW,
    );
    expect(result.items.map((b) => b.id)).toEqual(['3', '5']);
    expect(result.total).toBe(2);
  });

  // EPMCDMETST-52015: fixed dates are sort keys, not publication-window expectations.
  const categories: BookCategory[] = ['fiction', 'non-fiction'];
  const ratingFixtures: Omit<Book, 'category'>[] = [
    { id: 'a', title: 'Below threshold', format: 'hardcover', language: 'english', averageRating: 2.99, price: 60, publicationDate: '2026-01-06T00:00:00.000Z' },
    { id: 'b', title: 'Exactly three', format: 'hardcover', language: 'english', averageRating: 3, price: 30, publicationDate: '2026-01-03T00:00:00.000Z' },
    { id: 'c', title: 'Below four', format: 'paperback', language: 'english', averageRating: 3.99, price: 10, publicationDate: '2026-01-05T00:00:00.000Z' },
    { id: 'd', title: 'Exactly four', format: 'hardcover', language: 'spanish', averageRating: 4, price: 40, publicationDate: '2026-01-02T00:00:00.000Z' },
    { id: 'e', title: 'Below five', format: 'hardcover', language: 'english', averageRating: 4.99, price: 20, publicationDate: '2026-01-04T00:00:00.000Z' },
    { id: 'f', title: 'Exactly five', format: 'hardcover', language: 'english', averageRating: 5, price: 50, publicationDate: '2026-01-01T00:00:00.000Z' },
  ];
  const boundaryCatalog: Book[] = categories.flatMap((category) =>
    ratingFixtures.map((book) => ({ ...book, category, id: `${category}-${book.id}` })),
  );
  const tieCatalog: Book[] = [
    ...boundaryCatalog,
    ...categories.map((category): Book => ({
      ...ratingFixtures[3], category, id: `${category}-g`, title: 'Equal sort keys to d',
    })),
  ];
  const orderedCases: { sort: SortOption | undefined; three: string[]; four: string[] }[] = [
    { sort: undefined, three: ['b', 'c', 'd', 'e', 'f', 'g'], four: ['d', 'e', 'f', 'g'] },
    { sort: 'relevance', three: ['b', 'c', 'd', 'e', 'f', 'g'], four: ['d', 'e', 'f', 'g'] },
    { sort: 'price-high-to-low', three: ['f', 'd', 'g', 'b', 'e', 'c'], four: ['f', 'd', 'g', 'e'] },
    { sort: 'price-low-to-high', three: ['c', 'e', 'b', 'd', 'g', 'f'], four: ['e', 'd', 'g', 'f'] },
    { sort: 'rating-high-to-low', three: ['f', 'e', 'd', 'g', 'c', 'b'], four: ['f', 'e', 'd', 'g'] },
    { sort: 'publication-date-newest', three: ['c', 'e', 'b', 'd', 'g', 'f'], four: ['e', 'd', 'g', 'f'] },
    { sort: 'publication-date-oldest', three: ['f', 'd', 'g', 'b', 'e', 'c'], four: ['f', 'd', 'g', 'e'] },
  ];

  describe.each(categories)('cumulative ratings in %s (TASK-026)', (category) => {
    const ids = (suffixes: string[]): string[] => suffixes.map((id) => `${category}-${id}`);

    it('includes exact boundaries, excludes the other category, and nests 4+ inside 3+', () => {
      const three = searchBooks(boundaryCatalog, { category, minRating: 3 }, { page: 1, limit: 20 }, NOW);
      const four = searchBooks(boundaryCatalog, { category, minRating: 4 }, { page: 1, limit: 20 }, NOW);
      const all = searchBooks(boundaryCatalog, { category }, { page: 1, limit: 20 }, NOW);
      expect(three.items.map((b) => b.id)).toEqual(ids(['b', 'c', 'd', 'e', 'f']));
      expect(three.total).toBe(5);
      expect(four.items.map((b) => b.id)).toEqual(ids(['d', 'e', 'f']));
      expect(four.total).toBe(3);
      expect(all.items.map((b) => b.id)).toEqual(ids(['a', 'b', 'c', 'd', 'e', 'f']));
      expect(all.total).toBe(6);
      expect(three.items.map((b) => b.id)).toEqual(expect.arrayContaining(four.items.map((b) => b.id)));
    });

    it('intersects category, rating, format and language without losing higher ratings', () => {
      const cases = [
        { filters: { minRating: 3 as const, format: ['hardcover'] as BookFormat[] }, expected: ['b', 'd', 'e', 'f'] },
        { filters: { minRating: 3 as const, language: ['english'] as BookLanguage[] }, expected: ['b', 'c', 'e', 'f'] },
        { filters: { minRating: 3 as const, format: ['hardcover'] as BookFormat[], language: ['english'] as BookLanguage[] }, expected: ['b', 'e', 'f'] },
        { filters: { minRating: 4 as const, format: ['hardcover'] as BookFormat[], language: ['english'] as BookLanguage[] }, expected: ['e', 'f'] },
        { filters: { minRating: 3 as const, language: ['german'] as BookLanguage[] }, expected: [] },
      ];
      for (const { filters, expected } of cases) {
        const result = searchBooks(boundaryCatalog, { category, ...filters }, { page: 1, limit: 20 }, NOW);
        expect(result.items.map((b) => b.id)).toEqual(ids(expected));
        expect(result.total).toBe(expected.length);
      }
    });

    describe.each<MinRating>([3, 4])('%s+ sorting and pagination', (minRating) => {
      it.each(orderedCases)('preserves exact order and stable ties for $sort', ({ sort, three, four }) => {
        const expected = ids(minRating === 3 ? three : four);
        const filters = { category, minRating, sort };
        const full = searchBooks(tieCatalog, filters, { page: 1, limit: 20 }, NOW);
        expect(full.items.map((b) => b.id)).toEqual(expected);
        expect(full.total).toBe(expected.length);

        const concatenated: string[] = [];
        for (let page = 1; page <= expected.length / 2; page++) {
          const result = searchBooks(tieCatalog, filters, { page, limit: 2 }, NOW);
          const pageIds = result.items.map((b) => b.id);
          expect(pageIds).toEqual(expected.slice((page - 1) * 2, page * 2));
          expect(result).toMatchObject({ total: expected.length, page, limit: 2 });
          concatenated.push(...pageIds);
        }
        expect(concatenated).toEqual(expected);
        const beyond = searchBooks(tieCatalog, filters, { page: expected.length / 2 + 1, limit: 2 }, NOW);
        expect(beyond.items).toEqual([]);
        expect(beyond.total).toBe(expected.length);
      });
    });
  });

  it('paginates the filtered result set', () => {
    const result = searchBooks(catalog, { category: 'non-fiction' }, { page: 2, limit: 2 }, NOW);
    expect(result.total).toBe(3);
    expect(result.page).toBe(2);
    expect(result.items.map((b) => b.id)).toEqual(['5']);
  });
});
