export interface SearchHttpResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export interface SearchPageResult<Response extends SearchHttpResponse> {
  response: Response;
  body: unknown;
}

function isPageOutOfRange(body: unknown): boolean {
  if (typeof body !== 'object' || body === null || !('error' in body)) return false;
  const error = body.error;
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'PAGE_OUT_OF_RANGE';
}

async function readBody(response: SearchHttpResponse): Promise<unknown> {
  try { return await response.json(); } catch { return null; }
}

/** Retries one out-of-range page at page 1; a second range error is returned, never retried. */
export async function requestPageWithRecovery<Response extends SearchHttpResponse>(
  requestedPage: number,
  request: (page: number) => Promise<Response>,
  onRecovery: () => void,
  isCurrent: () => boolean = () => true,
): Promise<SearchPageResult<Response>> {
  let response = await request(requestedPage);
  let body = await readBody(response);
  if (!isCurrent() || requestedPage <= 1 || response.ok || response.status !== 400 || !isPageOutOfRange(body)) {
    return { response, body };
  }

  onRecovery();
  response = await request(1);
  body = await readBody(response);
  return { response, body };
}

export interface PaginationDisabledState {
  previous: boolean;
  next: boolean;
}

/** Derives navigation availability from only the currently settled response state. */
export function getPaginationDisabledState(
  page: number,
  total: number,
  isLoading: boolean,
  hasError: boolean,
): PaginationDisabledState {
  const unavailable = isLoading || hasError;
  const lastPage = Math.max(1, Math.ceil(total / 5));
  return {
    previous: unavailable || page <= 1,
    next: unavailable || total === 0 || page >= lastPage,
  };
}
