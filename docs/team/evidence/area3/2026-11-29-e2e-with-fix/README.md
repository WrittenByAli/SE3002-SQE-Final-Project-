# e2e with-fix run — 2026-11-29

## Authoritative result: e2e-run.txt
**30 passed, 1 failed** (clean seed, fix active).
Run sequence: env-reset → inject sqe-rb-a11y.js into container → bash tests/team/run.sh e2e.

The one remaining failure is `A11y: a booking in the list opens from the keyboard` (defect A11Y-2,
booking cards are onClick-only — not addressed by PR #18).

## Screenshots
The four `playwright-report-*.png` files are from an **intermediate run on stale data** (25 passed,
6 failed) that ran immediately before the final clean run. The HTML report server always serves the
last Playwright run, so the screenshots captured that earlier result. The text log above is the
authoritative evidence for the with-fix baseline.

## Before/after comparison (see also ../2026-11-29-e2e-without-fix/)
| Run | Passed | Failed | Key change |
|-----|--------|--------|------------|
| Without fix | 29 | 2 | Menu keyboard fails; booking card fails |
| **With fix** | **30** | **1** | Menu keyboard now passes; booking card still fails (A11Y-2) |
