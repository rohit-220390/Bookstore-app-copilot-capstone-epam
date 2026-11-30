# Changelog

## 2026-11-30 - EPMCDMETST-52015 - Cumulative ratings and approved UI refresh

- **Changed (Jira correction)**: Customer Reviews now uses cumulative
  `averageRating >= minRating` thresholds for Fiction and Non-Fiction. The
  `3★+` option includes 4- and 5-star books; `4★+` includes ratings at least 4.
  Labels, regression tests and README supersede the historical exclusive-bucket
  exception without changing filter-sort-pagination order.
- **Source**: Jira `EPMCDMETST-52015`, "Customer Reviews filter works" and
  "Consistency with Fiction"; bounded TASK-025 through TASK-029.
- **Changed (separate user request)**: Include the earlier approved UI refresh:
  branded header, responsive filter/result grids, updated tabs and controls,
  focus styling, and book cards with distinct title, metadata, rating and price.
  This refresh is user-requested scope, not a new Jira acceptance criterion.
- **Impact**: Code, tests, UI and documentation; no dependency changes.
- **Verification evidence**: Recorded independent TEST results: 112 tests across
  6 suites passed, with typecheck and server/browser builds exiting 0.
  Independent CODE_REVIEW recorded 132 tests across 10 suites and typecheck
  passing, with no actionable new blocker in the bounded change. Parent browser
  checks observed cumulative results, combined filtering/sorting, Clear All and
  no horizontal overflow at viewport widths 375 and 1280.
- **Known limitations**: No pre-change screenshot or before/after visual
  comparison exists. The user explicitly accepted source hashes and current
  browser evidence instead; HTML/CSS were unchanged during the rating correction,
  and reversing only label/comment edits in memory reproduced the original
  browser-source hash. This does not certify visual-baseline preservation.
  Date-edge semantics, pre-existing browser persistence, stale responses and
  denied-storage handling remain deferred; this is not all-nine-AC certification.
  No dependency advisory audit was performed. Token/cost metrics are unavailable;
  lifecycle records do not establish savings.
- **Integration limitation**: Publication-time fetch found `origin/main` at
  `0735dddb3e4a245cc7b96bbf45de04b17ae07b30`, three commits ahead of the verified
  local baseline `d2e2d14d2896da23b10c179e374b7e6fa7f1a844`, with overlapping
  enhancement changes. This branch preserves the verified worktree without
  merging or rebasing. Integration with current main is unverified and requires
  separately authorized reconciliation and revalidation before human merge.
