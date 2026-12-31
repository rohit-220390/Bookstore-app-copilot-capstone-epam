import type { AddressInfo } from 'node:net';
import type { Book } from '../../src/catalog/book.js';
import { createAppServer } from '../../src/api/app-server.js';

const catalog: Book[] = [
  { id: '1', title: 'Non-Fiction Hardcover EN', category: 'non-fiction', format: 'hardcover', language: 'english', publicationDate: '2026-01-01T00:00:00.000Z', averageRating: 4.5, price: 29.99 },
  { id: '2', title: 'Non-Fiction Paperback ES', category: 'non-fiction', format: 'paperback', language: 'spanish', publicationDate: '2026-01-01T00:00:00.000Z', averageRating: 3, price: 16.99 },
];

describe('createAppServer', () => {
  const server = createAppServer(catalog);
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('serves the UI shell at /', async () => {
    const res = await fetch(`${baseUrl}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/html/);
    const body = await res.text();
    expect(body).toContain('Bookstore Search');
  });

  it('serves static assets under /styles.css', async () => {
    const res = await fetch(`${baseUrl}/styles.css`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/css/);
  });

  it('still serves the JSON search API at /api/search', async () => {
    const res = await fetch(`${baseUrl}/api/search?category=non-fiction`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: Book[] };
    expect(body.items).toHaveLength(2);
  });

  it('matches the standalone API wrapper for repeated filters and empty-page boundaries', async () => {
    const repeated = await fetch(`${baseUrl}/api/search?category=non-fiction&format=hardcover&format=paperback`);
    expect(repeated.status).toBe(200);
    expect(((await repeated.json()) as { items: Book[] }).items.map((book) => book.id)).toEqual(['1', '2']);

    const emptyFirst = await fetch(`${baseUrl}/api/search?category=non-fiction&format=audiobook`);
    expect(emptyFirst.status).toBe(200);
    expect(await emptyFirst.json()).toMatchObject({ items: [], total: 0, page: 1, limit: 5 });

    const emptyLater = await fetch(`${baseUrl}/api/search?category=non-fiction&format=audiobook&page=2`);
    expect(emptyLater.status).toBe(400);
    expect(await emptyLater.json()).toMatchObject({ error: { code: 'PAGE_OUT_OF_RANGE', field: 'page' } });
  });

  it('rejects an exactly 8 KiB query only when the limit is exceeded', async () => {
    const prefix = '/api/search?category=non-fiction&unused=';
    const exact = await fetch(`${baseUrl}${prefix}${'x'.repeat(8 * 1024 - prefix.length)}`);
    expect(exact.status).toBe(200);
    const over = await fetch(`${baseUrl}${prefix}${'x'.repeat(8 * 1024 + 1 - prefix.length)}`);
    expect(over.status).toBe(400);
  });

  it('returns 404 for an unknown route', async () => {
    const res = await fetch(`${baseUrl}/unknown`);
    expect(res.status).toBe(404);
  });

  it('rejects directory traversal attempts outside the public directory', async () => {
    const res = await fetch(`${baseUrl}/../../package.json`);
    expect(res.status).toBe(404);
  });

  it('rejects directory traversal attempts outside the browser dist directory', async () => {
    const res = await fetch(`${baseUrl}/app/../../../package.json`);
    expect(res.status).toBe(404);
  });
});
