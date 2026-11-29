# Area 3 evidence index

Tool output as captured. Files are not edited after capture. Some were filtered **while being captured**, as noted below.
Failed, invalid and replaced runs are kept so the history is complete.

## Capture notes

- Where a run header says so, lines containing API tokens were removed at capture time (`grep -v indp_`). The same filter was
  applied to `2026-11-28-e2e-after-fix/`, `2026-11-29-zap-passive*/playwright-through-zap.txt` and the `e2e-*` folders of 2026-11-29.
- `login-response-headers.txt`: the cookie value was replaced with `<redacted>` at capture time.
- The first line of each k6 output and some other headers record the command that was run.
- Runs were made on a working tree with uncommitted changes. They are not CI runs.

## Runs the reports rely on

| Folder | What it shows |
|---|---|
| `2026-11-29-e2e-without-fix/` | Full browser suite without the accessibility override |
| `2026-11-29-e2e-with-fix/` | Full browser suite with the override (arrives with the PR that fixes issue #16) |
| `2026-11-28-a11y-before/`, `2026-11-28-a11y-after/` | axe and Lighthouse reports before and after the override |
| `2026-11-29-k6-500ms-1vu-r1/`, `-1vu-r2/`, `-5vu-r1/`, `-5vu-r2/` | The four load runs against the 500 ms limit |
| `2026-11-28-recovery-run3/` | Passing database recovery test |
| `2026-11-29-zap-passive-run2/` | ZAP passive scan, response headers, CSRF check |
| `2026-11-28-pip-audit/` | Dependency audit and the container's package versions |
| `2026-11-28-timeline-500/` | Timeline request returning 500 without the repeat parameters |

## Kept for history only

| Folder | Why it does not count |
|---|---|
| `2026-11-28-e2e/`, `-e2e-run2/` to `-run5/`, `-e2e-after-fix/`, `2026-11-29-e2e-final/` | Earlier versions of the tests, while faults in them were being fixed. `2026-11-28-e2e/` also records the 500 for a multi-day `NEVER` booking |
| `2026-11-28-k6-invalid-wrong-host/` | Invalid: every request got 404 because of the host name |
| `2026-11-28-k6-1vu-r*/`, `-5vu-r*/` | Replaced: used a 2000 ms threshold that did not match EC3 |
| `2026-11-28-recovery/`, `-recovery-run2/` | Incomplete: the script's readiness check sent a request that always returns 500 |
| `2026-11-29-zap-passive/` | Replaced: a time-zone fault in a test caused one extra failure |
| `2026-11-29-e2e-without-fix-isolation-fault/` | Replaced: one new test expected an empty date that an earlier test had booked |
