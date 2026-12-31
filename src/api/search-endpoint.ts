import { createServer, type Server } from 'node:http';
import type { Book } from '../catalog/book.js';
import { parsePagination, searchBooks, type SearchResult } from '../search/query-builder.js';
import { SearchValidationError, validateFilters } from '../search/validate-filters.js';

export interface SearchApiError { error: { code: string; message: string; field: string } }

export type SearchApiResponse =
  | { status: 200; body: SearchResult }
  | { status: 400 | 500; body: SearchApiError };

/**
 * Pure request handler: takes the catalog and raw (untrusted) query params, returns a typed
 * response with no HTTP-framework dependency, so it's testable without a running server.
 */
export function handleSearchRequest(
  catalog: Book[],
  rawQuery: Record<string, string | string[] | undefined>,
): SearchApiResponse {
  try {
    const category = rawQuery.category;
    if (typeof category !== 'string') throw new SearchValidationError({ code: 'INVALID_CATEGORY', message: 'Missing or duplicated category', field: 'category' });
    for (const field of ['publicationDate', 'minRating', 'sort', 'page', 'limit'] as const) {
      if (Array.isArray(rawQuery[field]) && rawQuery[field].length > 1) {
        throw new SearchValidationError({ code: 'INVALID_FILTER', message: `Repeated ${field} is not allowed`, field });
      }
    }
    const scalar = (value: string | string[] | undefined): string | undefined => typeof value === 'string' ? value : undefined;
    const format = rawQuery.format;
    const language = rawQuery.language;
    const filters = validateFilters({
      category,
      format: format as string | string[] | undefined,
      language: language as string | string[] | undefined,
      publicationDate: scalar(rawQuery.publicationDate),
      minRating: scalar(rawQuery.minRating),
      sort: scalar(rawQuery.sort),
    });
    const pagination = parsePagination(scalar(rawQuery.page), scalar(rawQuery.limit));
    const result = searchBooks(catalog, filters, pagination);
    if (pagination.page > Math.max(1, Math.ceil(result.total / pagination.limit))) {
      return { status: 400, body: { error: { code: 'PAGE_OUT_OF_RANGE', message: 'Page is outside available results', field: 'page' } } };
    }
    return { status: 200, body: result };
  } catch (error) {
    if (error instanceof SearchValidationError) return { status: 400, body: { error: error.shape } };
    return { status: 500, body: { error: { code: 'SERVER_ERROR', message: 'Unexpected server error', field: 'request' } } };
  }
}

/** Thin `node:http` wrapper exposing `GET /api/search` over `handleSearchRequest`. */
export function createSearchServer(catalog: Book[]): Server {
  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (req.method !== 'GET' || url.pathname !== '/api/search') {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found', field: 'route' } } satisfies SearchApiError));
      return;
    }

    if ((req.url ?? '').length > 8 * 1024) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 'INVALID_FILTER', message: 'Query string exceeds size limit', field: 'query' } }));
      return;
    }
    const rawQuery: Record<string, string | string[] | undefined> = {};
    for (const key of ['category', 'format', 'language', 'publicationDate', 'minRating', 'page', 'limit', 'sort']) {
      const values = url.searchParams.getAll(key);
      if (values.length === 1) rawQuery[key] = values[0];
      else if (values.length > 1) rawQuery[key] = values;
    }

    const { status, body } = handleSearchRequest(catalog, rawQuery);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  });
}
