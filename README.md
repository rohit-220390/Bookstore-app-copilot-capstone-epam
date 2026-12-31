# Bookstore App

Self-contained implementation of `EPMCDMETST-52015` (Non‑Fiction search filters, parity with Fiction). Independent of the parent repository's SDLC-pipeline tooling — this folder can be copied into its own repository as-is.

## Structure

- `src/catalog/` — `Book` data model, the shared Filter Option Catalog (Fiction/Non‑Fiction use identical filter groups/options), and the JSON-sourced seed fixture (`seed-data.json`).
- `src/search/` — filter validation (allow-list), relative publication-date filtering, query building and pagination.
- `src/api/` — `GET /api/search` HTTP endpoint (`search-endpoint.ts`) and the full app server (`app-server.ts`) that also serves the browser UI.
- `src/web/` — framework-agnostic filter panel and results-view presentation logic, plus `browser-app.ts` which wires them to real DOM elements.
- `public/` — the static HTML/CSS shell for the browser UI.

## Running

Run these commands **from inside `bookstore-app/`** (not the repo root), one at a time:

1. **Install dependencies** (first time only, or after pulling changes):
   ```bash
   cd bookstore-app
   npm install
   ```
2. **Run the tests** to confirm everything works:
   ```bash
   npm test
   ```
3. **Start the app** (this also compiles the browser UI bundle automatically):
   ```bash
   npm start
   ```
4. **Open the UI** in a browser: [http://localhost:3000/](http://localhost:3000/)
   - Switch between the **Fiction** / **Non-Fiction** tabs.
   - Apply **Format**, **Language**, **Publication Date**, and **Customer Reviews (★)** filters — results update automatically.
   - Use **Clear All Filters** to clear the active category's filters and return to page 1; the selected sort is preserved.
   - The browser stores a complete `bs` search snapshot in the visible page URL and reconciles it with guarded browser storage. Details and limitations are below.
   - The `GET /api/search` JSON endpoint remains available directly for scripted/API use, e.g. `curl "http://localhost:3000/api/search?category=fiction"`.
5. Stop the server with `Ctrl+C` in the terminal when done.

Other useful commands:

| Command | Purpose |
|---------|---------|
| `npm run build` | Compile only the server-side TypeScript to `dist/` |
| `npm run build:browser` | Compile only the browser UI (`src/web/browser-app.ts` + deps) to `dist-browser/` |
| `npm run typecheck` | Type-check without emitting output |

## Current Rating Behavior — EPMCDMETST-52015

Source: Jira `EPMCDMETST-52015`, "Customer Reviews filter works"; current-cycle
product confirmation withdraws the historical exclusive-bucket exception.
The `3★+` control includes every book with average rating at least 3, including
4- and 5-star books. `4★+` includes ratings at least 4. Both Fiction and
Non-Fiction use the same cumulative predicate before sorting and pagination.
The historical `3★ = [3, 4)` exception is superseded, not an alternative
interpretation of the current acceptance criteria.

That rating correction changed the rating predicate and labels without itself
changing the then-existing date filtering, selection, sorting, reset or browser
persistence wiring. Current browser state behavior is described below. This
rating correction alone is not certification of every scenario in the story.

## Current search, URL state, and verification

- **Filters and results:** Fiction and Non-Fiction use the same controls: multi-select Book Format
  (hardcover, paperback, ebook, audiobook) and Language (English, Spanish, French, German), one
  Publication Date window (last 30 days, last 6 months, last year), and one cumulative Customer
  Reviews threshold (`3★+` or `4★+`). Multiple selected values within Format or Language match
  any selected value; separate filter groups combine. Selection changes reset the page to 1.
  Filtering happens before sorting and pagination, so non-matching books are not substituted.
- **Sorting and paging:** The six choices are price high/low, rating high-to-low, publication date
  newest/oldest, and relevance. The UI uses five results per page; the current seed catalog has
  12 Non-Fiction records (unfiltered page sizes 5/5/2). Filter and sort selections remain in the
  search snapshot when paging. Previous/Next do not wrap and disable at the first/last page,
  while results are loading, and after a request error.
  Clear All clears filters for the active category, resets page to 1, and preserves that
  category's selected sort.
- **API:** `GET /api/search` accepts category, repeated `format` and `language` values, optional
  publication date, minimum rating, sort, page, and limit. The API defaults to page 1 and limit 5;
  explicit limits are 1–100. Valid results, including no matches (`items: []`), return HTTP 200.
  Invalid input returns HTTP 400 with a structured error, as does a page beyond the available
  results (`PAGE_OUT_OF_RANGE`), including any page above 1 when nothing matches; unexpected
  handler failures return HTTP 500. An empty page 1 is rendered as “No results found,” not as an
  API error. On `PAGE_OUT_OF_RANGE` the browser retries once at page 1. Other request failures show an
  error and a retry control rather than presenting the failure as an empty successful result.
- **URL-first state:** The `bs` query parameter carries a complete version-1 snapshot: active
  category, both categories' filters and sort, page, and limit. A valid URL snapshot is
  authoritative over local storage on load/reload; local storage is a fallback only when `bs` is
  absent. A malformed `bs` uses default state rather than partially restoring storage. When
  older per-category storage is migrated, a malformed entry is discarded whole for its category;
  a valid entry for the other category still migrates. UI
  changes replace the current URL entry and attempt guarded storage write/read-back; replacement
  does not create a history entry per filter action. The browser includes a `popstate` handler
  for URL restoration.
- **Visible-URL privacy and durability:** Search preferences for both categories, sort, and page
  are present in the URL and can be exposed through copied links, browser history, referrers,
  server/proxy logs, or analytics. Do not place credentials or personal data in search state.
  This documentation does not assert that a privacy policy, referrer control, log redaction, or
  retention policy is configured or approved. If the URL and storage cannot provide the current
  snapshot, the app retains current state in memory, displays a durability warning, and offers
  retry; a valid but stale URL takes precedence over storage and can prevent refresh recovery.
  Browser storage acquisition, retention, and history behavior can vary, so persistence is not
  guaranteed in every failure or browser condition.

**Verification evidence (this benchmark only; not a supported-browser policy):** The latest
product Jest run passed 14 suites / 156 tests; typecheck, server build, and browser build exited
0. Checks in Chrome 159.0.8154.113, across several runs, covered 5/5/2 pagination, all languages
and sorts, date-window fixture counts, Clear All, no results, reload with stale storage,
Back/Forward, denied storage acquisition, stale responses, dual persistence failure, and a
simulated HTTP 503 with retry. A targeted rerun covered page-1 recovery, disabled paging while
loading and after an error, and legacy storage migration; other journeys rely on the earlier
runs. Exact date-window boundaries were tested only with a fixed clock in automated tests. This
does not establish release readiness, privacy signoff, or support for other browsers.

## Known limitations (capstone scope)

- **In-memory catalog only** (`src/catalog/seed-data.json`, loaded and combined with a relative publication date at startup) — no database or server-side catalog persistence; catalog data resets on every process restart. Browser search preferences are separately stored in the URL and, when available, local storage. This supports the demo and tests, not blanket certification of `EPMCDMETST-52015`.
- **No UI framework** — `src/web/*.ts` (excluding `browser-app.ts`) expose presentation-logic classes (state + events) with no DOM dependency, so any UI framework can be wired on top; `browser-app.ts` is a minimal vanilla-DOM reference implementation.
- **Paths resolved via `process.cwd()`** — the app server and seed-data loader assume they are run with the working directory set to `bookstore-app/` (true for all `npm run …` scripts in this package).
- **Browser persistence limitations** — URL-first snapshots and guarded local-storage reconciliation are implemented, but refresh survival cannot be guaranteed if the current URL is stale or malformed and storage is unavailable, or if both persistence sinks fail. Dual-failure retry and denied storage acquisition were simulated in the Chrome benchmark; other browser conditions were not verified. No blanket browser-support claim is made.
- **Publication-date windows** — `last-30-days` uses a rolling 30 × 24-hour cutoff. `last-6-months` and `last-year` subtract UTC calendar months or a year, respectively, clamping the day to the last day of the target UTC month and preserving the UTC time of day. The cutoff and reference-time upper bound are inclusive, so future-dated records are excluded. These semantics are implemented, and the Chrome 159 benchmark checked fixture match counts for each window; exact boundaries were tested only in automated tests.
