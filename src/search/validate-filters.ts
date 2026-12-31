import type { BookCategory, BookFormat, BookLanguage } from '../catalog/book.js';
import {
  getFilterOptions,
  getSortOptions,
  type MinRating,
  type PublicationDateWindow,
  type SortOption,
} from '../catalog/filter-catalog.js';

export interface RawSearchFilters {
  category: string;
  format?: string | string[];
  language?: string | string[];
  publicationDate?: string;
  minRating?: string;
  sort?: string;
}

export interface ValidatedSearchFilters {
  category: BookCategory;
  format?: BookFormat[];
  language?: BookLanguage[];
  publicationDate?: PublicationDateWindow;
  minRating?: MinRating;
  sort?: SortOption;
}

export interface ValidationErrorShape {
  code: 'INVALID_CATEGORY' | 'INVALID_FILTER' | 'INVALID_SORT' | 'INVALID_PAGE' | 'INVALID_LIMIT';
  message: string;
  field: string;
}

export class SearchValidationError extends Error {
  constructor(public readonly shape: ValidationErrorShape) {
    super(shape.message);
  }
}

function invalid(field: string, message: string, code: ValidationErrorShape['code'] = 'INVALID_FILTER'): never {
  throw new SearchValidationError({ code, message, field });
}

const VALID_CATEGORIES: BookCategory[] = ['fiction', 'non-fiction'];

export function validateFilters(raw: RawSearchFilters): ValidatedSearchFilters {
  if (!VALID_CATEGORIES.includes(raw.category as BookCategory)) {
    invalid('category', 'Unsupported category', 'INVALID_CATEGORY');
  }
  const category = raw.category as BookCategory;
  const options = getFilterOptions(category);
  const sortOptions = getSortOptions(category);
  const result: ValidatedSearchFilters = { category };

  const parseMulti = (rawValue: string | string[] | undefined, field: 'format' | 'language'): string[] => {
    if (rawValue === undefined) return [];
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    if (values.length > 4) invalid(field, `At most four ${field} values are allowed`);
    const allowed = field === 'format' ? options.format as string[] : options.language as string[];
    if (values.some((value) => !allowed.includes(value))) invalid(field, `Unsupported ${field} value`);
    if (new Set(values).size !== values.length) invalid(field, `Duplicate ${field} value`);
    return values;
  };

  const formats = parseMulti(raw.format, 'format');
  const languages = parseMulti(raw.language, 'language');
  if (formats.length) result.format = formats as BookFormat[];
  if (languages.length) result.language = languages as BookLanguage[];

  if (raw.publicationDate !== undefined) {
    if (!(options.publicationDate as string[]).includes(raw.publicationDate)) {
      invalid('publicationDate', 'Unsupported publication date value');
    }
    result.publicationDate = raw.publicationDate as PublicationDateWindow;
  }
  if (raw.minRating !== undefined) {
    if (!/^(3|4)$/.test(raw.minRating)) invalid('minRating', 'Unsupported rating value');
    result.minRating = Number(raw.minRating) as MinRating;
  }
  if (raw.sort !== undefined) {
    if (!sortOptions.includes(raw.sort as SortOption)) invalid('sort', 'Unsupported sort value', 'INVALID_SORT');
    result.sort = raw.sort as SortOption;
  } else {
    result.sort = 'relevance';
  }
  return result;
}
