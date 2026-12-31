import type { BookCategory } from '../../src/catalog/book.js';
import { getFilterOptions } from '../../src/catalog/filter-catalog.js';
import { seedBooks } from '../../src/catalog/seed-data.js';
import { handleSearchRequest } from '../../src/api/search-endpoint.js';
import { InMemoryFilterPersistence, type FilterStatePort } from '../../src/web/filter-state-persistence.js';
import { SearchFiltersPanel } from '../../src/web/search-filters-panel.js';
import { ResultsView, type SearchFn } from '../../src/web/results-view.js';

/**
 * Scenario-oriented integration checks for EPMCDMETST-52015 using the real search stack.
 * Presentation/connected-port reconstruction is not browser-refresh or full-story certification.
 */
describe('EPMCDMETST-52015 acceptance criteria', () => {
  const ratingCases: { category: BookCategory; three: string[]; four: string[] }[] = [
    {
      category: 'non-fiction',
      three: ['nf1', 'nf2', 'nf3', 'nf5', 'nf6', 'nf7', 'nf8', 'nf9', 'nf10', 'nf11'],
      four: ['nf1', 'nf3', 'nf6', 'nf7', 'nf9', 'nf11'],
    },
    {
      category: 'fiction',
      three: ['f1', 'f2', 'f3', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10'],
      four: ['f1', 'f3', 'f6', 'f8', 'f10'],
    },
  ];

  function nextUpdate(view: ResultsView): Promise<void> {
    return new Promise<void>((resolve) => view.onUpdate(resolve));
  }

  function expectResults(view: ResultsView, ids: string[]): void {
    expect(view.getError()).toBeUndefined();
    expect(view.getItems().map((book) => book.id)).toEqual(ids);
    expect(view.getTotal()).toBe(ids.length);
  }

  it('Scenario: Filter availability on Non-Fiction results', () => {
    const options = getFilterOptions('non-fiction');
    expect(options.format.length).toBeGreaterThan(0);
    expect(options.language.length).toBeGreaterThan(0);
    expect(options.publicationDate.length).toBeGreaterThan(0);
    expect(options.minRating.length).toBeGreaterThan(0);
  });

  it('Scenario: Book Format filter works', () => {
    const response = handleSearchRequest(seedBooks, { category: 'non-fiction', format: ['hardcover'] });
    expect(response.status).toBe(200);
    if (response.status === 200) {
      expect(response.body.items.length).toBeGreaterThan(0);
      expect(response.body.items.every((b) => b.format === 'hardcover' && b.category === 'non-fiction')).toBe(true);
    }
  });

  it('Scenario: Language filter works', () => {
    const response = handleSearchRequest(seedBooks, { category: 'non-fiction', language: ['spanish'] });
    expect(response.status).toBe(200);
    if (response.status === 200) {
      expect(response.body.items.length).toBeGreaterThan(0);
      expect(response.body.items.every((b) => b.language === 'spanish' && b.category === 'non-fiction')).toBe(true);
    }
  });

  it('Scenario: Publication Date filter works', () => {
    const response = handleSearchRequest(seedBooks, { category: 'non-fiction', publicationDate: 'last-30-days' });
    expect(response.status).toBe(200);
    if (response.status === 200) {
      expect(response.body.items.length).toBeGreaterThan(0);
      // nf2 (~90 days ago) must be excluded from the 30-day window.
      expect(response.body.items.find((b) => b.id === 'nf2')).toBeUndefined();
    }
  });

  it.each(ratingCases)('Scenario: Customer Reviews filter works â€” $category cumulative membership', ({ category, three, four }) => {
    const fourPlus = handleSearchRequest(seedBooks, { category, minRating: '4', limit: '20' });
    const threePlus = handleSearchRequest(seedBooks, { category, minRating: '3', limit: '20' });
    expect(fourPlus.status).toBe(200);
    expect(threePlus.status).toBe(200);
    if (fourPlus.status === 200 && threePlus.status === 200) {
      expect(fourPlus.body.items.map((b) => b.id)).toEqual(four);
      expect(fourPlus.body.total).toBe(four.length);
      expect(threePlus.body.items.map((b) => b.id)).toEqual(three);
      expect(threePlus.body.total).toBe(three.length);
      expect(threePlus.body.items.map((b) => b.id)).toEqual(expect.arrayContaining(four));
      if (category === 'non-fiction') {
        expect(threePlus.body.items.map((b) => b.id)).toContain('nf1');
        expect(threePlus.body.items.map((b) => b.id)).not.toContain('nf4');
      }
    }
  });

  it('Scenario: Consistency with Fiction', () => {
    expect(getFilterOptions('fiction')).toEqual(getFilterOptions('non-fiction'));
  });

  const searchViaApi: SearchFn = async (category, filters, page) => {
    const response = handleSearchRequest(seedBooks, {
      category,
      format: filters.format,
      language: filters.language,
      publicationDate: filters.publicationDate,
      minRating: filters.minRating !== undefined ? String(filters.minRating) : undefined,
      sort: filters.sort,
      page: String(page),
      limit: '20',
    });
    if (response.status !== 200) throw new Error(response.body.error.message);
    return response.body;
  };

  it.each(ratingCases)('replaces 3â†’4â†’3 and ignores the active star in $category (TASK-028)', async ({ category, three, four }) => {
    const observedSearch = jest.fn(searchViaApi);
    const panel = new SearchFiltersPanel(category);
    const changes = jest.fn();
    panel.onChange(changes);
    const view = new ResultsView(panel, observedSearch);
    await view.refresh();

    for (const rating of [3, 4, 3] as const) {
      const updated = nextUpdate(view);
      panel.clickStar(rating);
      await updated;
      expect(panel.getSelectedFilters()).toEqual({ minRating: rating });
      expectResults(view, rating === 3 ? three : four);
      expect(observedSearch).toHaveBeenLastCalledWith(category, { minRating: rating }, 1);
    }

    expect(changes).toHaveBeenCalledTimes(3);
    expect(observedSearch).toHaveBeenCalledTimes(4);
    panel.clickStar(3);
    expect(changes).toHaveBeenCalledTimes(3);
    expect(observedSearch).toHaveBeenCalledTimes(4);
    expect(panel.getSelectedFilters()).toEqual({ minRating: 3 });
    expectResults(view, three);
  });

  it('replays cumulative rating/sort, then clears both through a connected port (TASK-028)', async () => {
    const persistence = new InMemoryFilterPersistence();
    const observedSearch = jest.fn(searchViaApi);
    const panel = new SearchFiltersPanel('non-fiction');
    const view = new ResultsView(panel, observedSearch, persistence);
    const sortedIds = ['nf6', 'nf1', 'nf10', 'nf9', 'nf11', 'nf7', 'nf2', 'nf5', 'nf8', 'nf3'];
    const allSortedIds = ['nf6', 'nf1', 'nf10', 'nf9', 'nf4', 'nf11', 'nf7', 'nf2', 'nf5', 'nf8', 'nf3', 'nf12'];
    await view.refresh();

    const rated = nextUpdate(view);
    panel.clickStar(3);
    await rated;
    expectResults(view, ratingCases[0].three);
    expect(observedSearch).toHaveBeenLastCalledWith('non-fiction', { minRating: 3 }, 1);

    const sorted = nextUpdate(view);
    panel.selectSort('price-high-to-low');
    await sorted;
    const selections = { minRating: 3, sort: 'price-high-to-low' } as const;
    expect(panel.getSelectedFilters()).toEqual(selections);
    expect(persistence.load('non-fiction')).toEqual(selections);
    expectResults(view, sortedIds);
    expect(observedSearch).toHaveBeenLastCalledWith('non-fiction', selections, 1);

    // Constructor hydration starts an async search; subscribe before its completion.
    const restoredPanel = new SearchFiltersPanel('non-fiction');
    const restoredView = new ResultsView(restoredPanel, observedSearch, persistence);
    await nextUpdate(restoredView);
    expect(restoredPanel.getSelectedFilters()).toEqual(selections);
    expectResults(restoredView, sortedIds);
    expect(observedSearch).toHaveBeenLastCalledWith('non-fiction', selections, 1);

    const changes = jest.fn();
    restoredPanel.onChange(changes);
    const cleared = nextUpdate(restoredView);
    restoredView.clearFilters();
    await cleared;
    expect(changes).toHaveBeenCalledTimes(1);
    expect(changes).toHaveBeenLastCalledWith({ sort: 'price-high-to-low' });
    expect(restoredPanel.getSelectedFilters()).toEqual({ sort: 'price-high-to-low' });
    expect(persistence.load('non-fiction')).toEqual({ sort: 'price-high-to-low' });
    expectResults(restoredView, allSortedIds);
    expect(observedSearch).toHaveBeenLastCalledWith('non-fiction', { sort: 'price-high-to-low' }, 1);

    const clearedPanel = new SearchFiltersPanel('non-fiction');
    const clearedView = new ResultsView(clearedPanel, observedSearch, persistence);
    await clearedView.refresh();
    expect(clearedPanel.getSelectedFilters()).toEqual({ sort: 'price-high-to-low' });
    expectResults(clearedView, allSortedIds);
    expect(observedSearch).toHaveBeenLastCalledWith('non-fiction', { sort: 'price-high-to-low' }, 1);
  });

  it('Scenario: Clear all filters', async () => {
    const panel = new SearchFiltersPanel('non-fiction');
    const view = new ResultsView(panel, searchViaApi);
    await view.refresh();
    const unfilteredTotal = view.getTotal();

    panel.selectFormat('hardcover');
    await Promise.resolve();
    expect(view.getTotal()).toBeLessThan(unfilteredTotal);

    view.clearFilters();
    await Promise.resolve();

    expect(panel.getSelectedFilters()).toEqual({});
    expect(view.getTotal()).toBe(unfilteredTotal);
  });

  it('Scenario: Filter state is preserved after page refresh â€” connected-port reconstruction only', async () => {
    const persistence: FilterStatePort = new InMemoryFilterPersistence();

    const firstPanel = new SearchFiltersPanel('non-fiction');
    const firstView = new ResultsView(firstPanel, searchViaApi, persistence);
    await firstView.refresh();
    firstPanel.selectFormat('hardcover');
    await Promise.resolve();

    // Reconstruct presentation objects with the same port; this does not exercise browser wiring.
    const refreshedPanel = new SearchFiltersPanel('non-fiction');
    const refreshedView = new ResultsView(refreshedPanel, searchViaApi, persistence);
    await Promise.resolve();

    expect(refreshedPanel.getSelectedFilters()).toEqual({ format: ['hardcover'] });
    expect(refreshedView.getItems().every((b) => b.format === 'hardcover')).toBe(true);
  });

  it('Scenario: Filtering works with sorting (TASK-024)', async () => {
    // Apply filter to Non-Fiction results
    const response = handleSearchRequest(seedBooks, {
      category: 'non-fiction',
      format: ['ebook'],
      sort: 'price-high-to-low',
    });
    
    expect(response.status).toBe(200);
    if (response.status === 200) {
      // Verify filtered results (only ebooks)
      expect(response.body.items.length).toBeGreaterThan(0);
      expect(response.body.items.every((b) => b.format === 'ebook' && b.category === 'non-fiction')).toBe(true);
      
      // Verify sorting (price high to low within filtered ebooks)
      for (let i = 1; i < response.body.items.length; i++) {
        expect(response.body.items[i - 1].price).toBeGreaterThanOrEqual(response.body.items[i].price);
      }
      
      // Verify applied filters remain active (not cleared by sorting)
      const filteredIds = response.body.items.map((b) => b.id);
      const unfilteredSorted = handleSearchRequest(seedBooks, {
        category: 'non-fiction',
        sort: 'price-high-to-low',
      });
      if (unfilteredSorted.status === 200) {
        // Unfiltered sorted should have more items than filtered sorted
        expect(unfilteredSorted.body.total).toBeGreaterThan(response.body.total);
      }
    }
  });
});
