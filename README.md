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
   - Use **Clear All Filters** to reset filters and sorting. The persistence helper supports per-category storage, but browser wiring has the limitations listed below; refresh persistence is not fully certified.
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

This correction and its rating-label changes preserve the existing redesigned
layout and do not change date filtering, selection, sorting, reset or browser
persistence wiring. It is not certification of every scenario in the story.

## Known limitations (capstone scope)

- **In-memory catalog only** (`src/catalog/seed-data.json`, loaded and combined with a relative publication date at startup) — no persistence/database. Data resets on every process restart. This supports the demo and tests, not blanket certification of `EPMCDMETST-52015`; swap in a real data store before production use.
- **No UI framework** — `src/web/*.ts` (excluding `browser-app.ts`) expose presentation-logic classes (state + events) with no DOM dependency, so any UI framework can be wired on top; `browser-app.ts` is a minimal vanilla-DOM reference implementation.
- **Paths resolved via `process.cwd()`** — the app server and seed-data loader assume they are run with the working directory set to `bookstore-app/` (true for all `npm run …` scripts in this package).
- **Browser persistence** — existing wiring attaches persistence only on initial category load, not after category switching. Full Non-Fiction refresh persistence is not certified and is outside this rating correction.
- **Publication-date edge semantics** — timezone, calendar arithmetic and upper-bound rules remain deferred by the product owner; existing date behavior is unchanged.
- **Other deferred browser resilience** — rapid requests may display stale responses, and denied browser storage needs separate handling. This change does not repair or certify those paths.
