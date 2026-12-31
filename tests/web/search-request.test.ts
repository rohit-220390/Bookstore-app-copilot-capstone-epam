import { getPaginationDisabledState, requestPageWithRecovery, type SearchHttpResponse } from '../../src/web/search-request.js';

function response(status: number, body: unknown): SearchHttpResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('browser search requests and pagination state', () => {
  it('recovers an out-of-range page once and accepts a valid empty page-one response', async () => {
    const delayedPageTwo = deferred<SearchHttpResponse>();
    const requestedPages: number[] = [];
    const recover = jest.fn();
    const operation = requestPageWithRecovery(2, async (page) => {
      requestedPages.push(page);
      return page === 2
        ? delayedPageTwo.promise
        : response(200, { items: [], total: 0, page: 1, limit: 5 });
    }, recover);

    expect(getPaginationDisabledState(2, 12, true, false)).toEqual({ previous: true, next: true });
    delayedPageTwo.resolve(response(400, { error: { code: 'PAGE_OUT_OF_RANGE' } }));
    const result = await operation;

    expect(requestedPages).toEqual([2, 1]);
    expect(recover).toHaveBeenCalledTimes(1);
    expect(result.response.status).toBe(200);
    expect(result.body).toEqual({ items: [], total: 0, page: 1, limit: 5 });
    expect(getPaginationDisabledState(1, 0, false, false)).toEqual({ previous: true, next: true });
  });

  it('does not loop if page one itself receives PAGE_OUT_OF_RANGE', async () => {
    const request = jest.fn(async (_page: number) => response(400, { error: { code: 'PAGE_OUT_OF_RANGE' } }));
    const result = await requestPageWithRecovery(2, request, jest.fn());

    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls.map(([page]) => page)).toEqual([2, 1]);
    expect(result.response.status).toBe(400);
  });

  it('disables stale navigation during loading and errors, then restores settled page boundaries', () => {
    expect(getPaginationDisabledState(1, 12, false, false)).toEqual({ previous: true, next: false });
    expect(getPaginationDisabledState(3, 12, false, false)).toEqual({ previous: false, next: true });
    expect(getPaginationDisabledState(1, 12, true, false)).toEqual({ previous: true, next: true });
    expect(getPaginationDisabledState(2, 12, false, true)).toEqual({ previous: true, next: true });
  });
});
