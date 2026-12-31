import type { BookCategory, BookFormat, BookLanguage } from '../catalog/book.js';
import type { MinRating, PublicationDateWindow, SortOption } from '../catalog/filter-catalog.js';

export interface CategoryState {
  formats: BookFormat[];
  languages: BookLanguage[];
  publicationDate: PublicationDateWindow | null;
  minRating: MinRating | null;
  sort: SortOption;
}

export interface SearchSnapshot {
  version: 1;
  active: BookCategory;
  categories: Record<BookCategory, CategoryState>;
  page: number;
  limit: 5;
}

export function createDefaultSnapshot(): SearchSnapshot {
  const state = (): CategoryState => ({
    formats: [], languages: [], publicationDate: null, minRating: null, sort: 'relevance',
  });
  return { version: 1, active: 'fiction', categories: { fiction: state(), 'non-fiction': state() }, page: 1, limit: 5 };
}
