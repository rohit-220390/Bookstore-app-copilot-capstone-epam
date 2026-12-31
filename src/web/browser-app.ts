import type { Book, BookCategory, BookFormat, BookLanguage } from '../catalog/book.js';
import type { MinRating, PublicationDateWindow, SortOption } from '../catalog/filter-catalog.js';
import { acquireStorage, readSnapshot, readLegacySnapshot, snapshotKeyPresent } from './search-state-storage.js';
import { createDefaultSnapshot, type SearchSnapshot } from './search-state.js';
import { classifyAndParseUrl } from './search-state-url.js';
import { reconcileSnapshot } from './search-state-reconciliation.js';
import { getPaginationDisabledState, requestPageWithRecovery } from './search-request.js';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

const tabs = element<HTMLElement>('category-tabs');
const filtersEl = element<HTMLElement>('filters');
const clearEl = element<HTMLButtonElement>('clear-all');
const loadingEl = element<HTMLElement>('loading');
const noticeEl = element<HTMLElement>('notice');
const durabilityRetryEl = document.createElement('button');
durabilityRetryEl.id = 'retry-durability';
durabilityRetryEl.type = 'button';
durabilityRetryEl.textContent = 'Retry durability';
durabilityRetryEl.hidden = true;
noticeEl.after(durabilityRetryEl);
const errorEl = element<HTMLElement>('error');
const retryEl = element<HTMLButtonElement>('retry');
const summaryEl = element<HTMLElement>('summary');
const resultsEl = element<HTMLUListElement>('results');
const previousEl = element<HTMLButtonElement>('previous');
const nextEl = element<HTMLButtonElement>('next');
const pageEl = element<HTMLElement>('page-display');

let storage = acquireStorage();
let snapshot: SearchSnapshot = createDefaultSnapshot();
let items: Book[] = [];
let total = 0;
let viewPage = 1;
let requestGeneration = 0;
let isLoading = false;

function activeCategory(): BookCategory { return snapshot.active; }

function startup(): void {
  let classification: ReturnType<typeof classifyAndParseUrl>;
  try { classification = classifyAndParseUrl(new URL(window.location.href)); }
  catch { classification = { classification: 'malformed', snapshot: createDefaultSnapshot() }; }
  if (classification.classification === 'valid') {
    snapshot = classification.snapshot;
    reconcile();
  } else if (classification.classification === 'malformed') {
    snapshot = createDefaultSnapshot();
    noticeEl.hidden = false;
    noticeEl.textContent = 'This link contains invalid search state. Default search state was applied.';
  } else {
    snapshot = readSnapshot(storage) ?? (snapshotKeyPresent(storage) ? createDefaultSnapshot() : readLegacySnapshot(storage) ?? createDefaultSnapshot());
    reconcile();
  }
  void refresh();
}

function reconcile(): void {
  // Reacquire on every reconciliation so a temporarily unavailable storage
  // accessor can recover when the user retries or performs another action.
  storage = acquireStorage() ?? storage;
  const durable = reconcileSnapshot(
    snapshot,
    storage,
    () => new URL(window.location.href),
    (next) => window.history.replaceState(window.history.state, '', `${next.pathname}${next.search}${next.hash}`),
  );
  if (!durable) {
    noticeEl.hidden = false;
    noticeEl.textContent = 'Your current selections may not survive a refresh.';
    durabilityRetryEl.hidden = false;
  } else {
    noticeEl.hidden = true;
    durabilityRetryEl.hidden = true;
  }
}

function paramsForSearch(page = snapshot.page): URLSearchParams {
  const state = snapshot.categories[activeCategory()];
  const params = new URLSearchParams({ category: activeCategory(), page: String(page), limit: '5', sort: state.sort });
  for (const value of state.formats) params.append('format', value);
  for (const value of state.languages) params.append('language', value);
  if (state.publicationDate) params.set('publicationDate', state.publicationDate);
  if (state.minRating !== null) params.set('minRating', String(state.minRating));
  return params;
}

async function refresh(): Promise<void> {
  const generation = ++requestGeneration;
  isLoading = true;
  items = [];
  errorEl.hidden = true;
  retryEl.hidden = true;
  render();
  try {
    const { response, body } = await requestPageWithRecovery(
      snapshot.page,
      (page) => fetch(`/api/search?${paramsForSearch(page).toString()}`),
      () => { snapshot.page = 1; reconcile(); render(); },
      () => generation === requestGeneration,
    );
    if (generation !== requestGeneration) return;
    const searchBody = body as { items?: Book[]; total?: number; page?: number; limit?: number; error?: unknown } | null;
    if (!response.ok) {
      throw new Error('The search request failed.');
    }
    if (!searchBody || !Array.isArray(searchBody.items) || typeof searchBody.total !== 'number') throw new Error('The search returned an invalid response.');
    items = searchBody.items;
    total = searchBody.total;
    viewPage = searchBody.page ?? snapshot.page;
    snapshot.page = viewPage;
    errorEl.hidden = true;
  } catch {
    if (generation !== requestGeneration) return;
    items = [];
    total = 0;
    errorEl.textContent = 'Unable to load results. Please try again.';
    errorEl.hidden = false;
    retryEl.hidden = false;
  } finally {
    if (generation === requestGeneration) {
      isLoading = false;
      render();
    }
  }
}

function mutate(resetPage: boolean): void {
  if (resetPage) snapshot.page = 1;
  reconcile();
  void refresh();
}

function human(value: string): string {
  return value.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function renderGroup<T extends string>(label: string, values: readonly T[], active: readonly T[], onToggle: (value: T) => void): HTMLElement {
  const fieldset = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = label;
  fieldset.appendChild(legend);
  for (const value of values) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = human(value);
    button.className = active.includes(value) ? 'option active' : 'option';
    button.setAttribute('aria-pressed', active.includes(value) ? 'true' : 'false');
    button.addEventListener('click', () => onToggle(value));
    fieldset.appendChild(button);
  }
  return fieldset;
}

function render(): void {
  for (const tab of tabs.querySelectorAll<HTMLButtonElement>('button')) {
    tab.classList.toggle('active', tab.dataset.category === activeCategory());
  }
  const state = snapshot.categories[activeCategory()];
  filtersEl.replaceChildren();
  filtersEl.appendChild(renderGroup<BookFormat>('Book Format', ['hardcover','paperback','ebook','audiobook'], state.formats, (value) => {
    state.formats = state.formats.includes(value) ? state.formats.filter((item) => item !== value) : [...state.formats, value];
    mutate(true);
  }));
  filtersEl.appendChild(renderGroup<BookLanguage>('Language', ['english','spanish','french','german'], state.languages, (value) => {
    state.languages = state.languages.includes(value) ? state.languages.filter((item) => item !== value) : [...state.languages, value];
    mutate(true);
  }));

  const dateField = document.createElement('fieldset');
  const dateLegend = document.createElement('legend');
  dateLegend.textContent = 'Publication Date';
  dateField.appendChild(dateLegend);
  for (const value of ['last-30-days','last-6-months','last-year'] as PublicationDateWindow[]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = human(value);
    button.className = state.publicationDate === value ? 'option active' : 'option';
    button.addEventListener('click', () => { state.publicationDate = state.publicationDate === value ? null : value; mutate(true); });
    dateField.appendChild(button);
  }
  filtersEl.appendChild(dateField);

  const ratingField = document.createElement('fieldset');
  const ratingLegend = document.createElement('legend');
  ratingLegend.textContent = 'Customer Reviews';
  ratingField.appendChild(ratingLegend);
  for (const value of [3, 4] as MinRating[]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${value}\u2605+`;
    button.className = state.minRating === value ? 'star active' : 'star';
    button.addEventListener('click', () => { state.minRating = state.minRating === value ? null : value; mutate(true); });
    ratingField.appendChild(button);
  }
  filtersEl.appendChild(ratingField);

  const sortField = document.createElement('fieldset');
  const sortLegend = document.createElement('legend');
  sortLegend.textContent = 'Sort By';
  sortField.appendChild(sortLegend);
  const select = document.createElement('select');
  select.className = 'sort-dropdown';
  const sorts: SortOption[] = ['price-high-to-low','price-low-to-high','rating-high-to-low','publication-date-newest','publication-date-oldest','relevance'];
  for (const value of sorts) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = human(value);
    option.selected = state.sort === value;
    select.appendChild(option);
  }
  select.addEventListener('change', () => { state.sort = select.value as SortOption; mutate(true); });
  sortField.appendChild(select);
  filtersEl.appendChild(sortField);

  loadingEl.hidden = !isLoading;
  summaryEl.textContent = `${total} result(s) — page ${snapshot.page}`;
  resultsEl.replaceChildren();
  if (!isLoading && items.length === 0 && errorEl.hidden) {
    const li = document.createElement('li');
    li.textContent = 'No results found';
    resultsEl.appendChild(li);
  }
  for (const book of items) {
    const li = document.createElement('li');
    const title = document.createElement('span');
    title.className = 'book-title';
    title.textContent = book.title;
    li.appendChild(title);
    const meta = document.createElement('span');
    meta.className = 'book-meta';
    meta.textContent = `${book.format} · ${book.language}`;
    li.appendChild(meta);
    const footer = document.createElement('div');
    footer.className = 'book-footer';
    const rating = document.createElement('span');
    rating.className = 'book-rating';
    rating.textContent = `★ ${book.averageRating.toFixed(1)}`;
    const price = document.createElement('span');
    price.className = 'book-price';
    price.textContent = `$${book.price.toFixed(2)}`;
    footer.append(rating, price);
    li.appendChild(footer);
    resultsEl.appendChild(li);
  }
  const pagination = getPaginationDisabledState(snapshot.page, total, isLoading, !errorEl.hidden);
  previousEl.disabled = pagination.previous;
  nextEl.disabled = pagination.next;
  pageEl.textContent = `Page ${snapshot.page}`;
}

clearEl.addEventListener('click', () => {
  const state = snapshot.categories[activeCategory()];
  state.formats = [];
  state.languages = [];
  state.publicationDate = null;
  state.minRating = null;
  mutate(true);
});

previousEl.addEventListener('click', () => {
  if (!isLoading && errorEl.hidden && snapshot.page > 1) { snapshot.page--; mutate(false); }
});
nextEl.addEventListener('click', () => {
  const lastPage = Math.max(1, Math.ceil(total / 5));
  if (!isLoading && errorEl.hidden && snapshot.page < lastPage) { snapshot.page++; mutate(false); }
});
retryEl.addEventListener('click', () => void refresh());
durabilityRetryEl.addEventListener('click', () => reconcile());

for (const tab of tabs.querySelectorAll<HTMLButtonElement>('button')) {
  tab.addEventListener('click', () => {
    const category = tab.dataset.category as BookCategory | undefined;
    if (!category || category === activeCategory()) return;
    snapshot.active = category;
    snapshot.page = 1;
    mutate(false);
  });
}

window.addEventListener('popstate', () => {
  ++requestGeneration;
  let classification: ReturnType<typeof classifyAndParseUrl>;
  try { classification = classifyAndParseUrl(new URL(window.location.href)); }
  catch { classification = { classification: 'malformed', snapshot: createDefaultSnapshot() }; }
  if (classification.classification === 'valid') {
    snapshot = classification.snapshot;
    reconcile();
  } else if (classification.classification === 'malformed') {
    snapshot = createDefaultSnapshot();
    noticeEl.hidden = false;
    noticeEl.textContent = 'This link contains invalid search state. Default search state was applied.';
    durabilityRetryEl.hidden = true;
  } else {
    snapshot = readSnapshot(storage) ?? (snapshotKeyPresent(storage) ? createDefaultSnapshot() : readLegacySnapshot(storage) ?? createDefaultSnapshot());
    reconcile();
  }
  void refresh();
});

startup();
