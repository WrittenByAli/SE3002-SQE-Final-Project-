# Performance & Recovery (Area 3, Muhammad Ali)

> k6 raw output in `docs/team/evidence/area3/<date>-k6-<run>/`.
> Recovery test output in `docs/team/evidence/area3/<date>-recovery/`.

---

## 1. Operation selected

**`POST /rooms/api/booking/create`** (Workflow A) + **`GET /rooms/api/rooms/<id>/timeline`**.

Justification: `booking/create` is the state-changing core of Workflow A. It validates business
rules (BR1, BR4), persists the Reservation, and reads slot availability — the most expensive
server-side operation. The timeline read exercises the read path post-write and validates that the
newly created booking is reflected in the room's availability.

---

## 2. Performance limits (set before testing)

The booking limit comes from R-07 and EC3 in [risk-register.md](risk-register.md), written on 2026-11-28 before any load run
(commit `801b917`). The script applies the same number to the timeline read.

| Metric | Limit | Source / justification |
|---|---|---|
| p95 latency, booking create | < 500 ms | EC3 / R-07 |
| p95 latency, timeline read | < 500 ms | Same limit as the write; EC3 itself only names booking create |
| Unexpected error rate | < 1 % | EC3; the load script sends only valid, unique slots, so every non-success counts |

**Draft rationale** (written on 2026-11-29, after the limit was set and the runs were done; the owner must confirm or replace it):
- A booking submit is an interactive action: the user waits on the dialog for the result. Common response-time guidance
  (Nielsen) puts about 1 s as the point where a user's flow of thought is interrupted. A 500 ms server p95 keeps half of that
  for the network and for drawing the result.
- The timeline is read while the user chooses a slot, so it gets the same limit.
- 1 % errors: every request the script sends is valid, so failures should be absent. The margin tolerates an isolated glitch
  without hiding a repeated fault.

---

## 3. k6 results

Script: `tests/team/perf/booking-load.js`
Run command: `K6_VUS=<1|5> bash tests/team/run.sh perf booking-load.js`, with `env-reset` before each run.
Each run: 10 s ramp-up, 60 s measured, 10 s ramp-down. Only requests started in the 60 s window are in the figures below.
Req/s = measured requests (create + timeline) / 60; k6's printed rate also includes ramp time. Each VU pauses 1 s per iteration.

| Run | VUs | Create p95 | Timeline p95 | Measured requests | Req/s | Unexpected errors | All limits met | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1vu-r1 | 1 | 156.58ms | 82.86ms | 100 | 1.67 | 0.00% (0/100) | Yes | `docs/team/evidence/area3/2026-11-29-k6-500ms-1vu-r1/k6-output.txt` |
| 1vu-r2 | 1 | 156.87ms | 91.9ms | 98 | 1.63 | 0.00% (0/98) | Yes | `docs/team/evidence/area3/2026-11-29-k6-500ms-1vu-r2/k6-output.txt` |
| 5vu-r1 | 5 | 230.45ms | 109.2ms | 494 | 8.23 | 0.00% (0/494) | Yes | `docs/team/evidence/area3/2026-11-29-k6-500ms-5vu-r1/k6-output.txt` |
| 5vu-r2 | 5 | 142.57ms | 80.26ms | 518 | 8.63 | 0.00% (0/518) | Yes | `docs/team/evidence/area3/2026-11-29-k6-500ms-5vu-r2/k6-output.txt` |
| 1vu-r3 | 1 | 116.09ms | 62.65ms | 104 | 1.73 | 0.00% (0/104) | Yes | `docs/team/evidence/area3/2026-11-29-k6-rerun/k6-1vu-results-and-5vu-start.png` |
| 5vu-r3 | 5 | 148.28ms | 98.47ms | 512 | 8.53 | 0.00% (0/512) | Yes | `docs/team/evidence/area3/2026-11-29-k6-rerun/k6-5vu-results.png` |

**EC3 verdict: met** in all four runs: booking-create p95 below 500 ms and error rate below 1 %.

**Superseded runs.** The folders `2026-11-28-k6-1vu-r*` and `2026-11-28-k6-5vu-r*` used a 2000 ms threshold that did not match
EC3 (an error introduced by the AI assistant). The limit was restored to 500 ms and all four runs were repeated; only the runs
above count.

An earlier attempt is invalid and excluded: every request failed because the app returns 404 for the host name
`host.docker.internal` (`docs/team/evidence/area3/2026-11-28-k6-invalid-wrong-host/k6-output.txt`). The script now sends the configured host name.

---

## 4. Observations

All four k6 test runs passed the EC3 requirement. The 95th-percentile response times for both booking creation and timeline reading remained below the 500 ms limit, with no unexpected errors recorded across more than 1,200 requests.

The results did not show a consistent increase in latency when the load increased from 1 to 5 virtual users. The two 1-VU runs recorded booking-creation p95 values of approximately 157 ms, while the 5-VU runs recorded 230 ms and 143 ms. In fact, the second 5-VU run was faster than both 1-VU runs.

The difference between the two 5-VU runs was greater than the difference between the 1-VU and 5-VU results. This indicates noticeable variation between test runs. Local Docker environment conditions may have contributed to this variation, although the results alone cannot confirm its exact cause.

These tests demonstrate that the application handled the tested workload within the required performance limits. However, they do not establish the system's maximum capacity. Since each virtual user waits approximately one second between iterations, five virtual users generated only around six requests per second. Therefore, further testing with higher traffic would be needed to determine how the application performs under heavier, production-level workloads.

---

## 5. Recovery test

Script: `tests/team/perf/recovery_test.py`
Run command: `python tests/team/perf/recovery_test.py`
Evidence (passing run): `docs/team/evidence/area3/2026-11-28-recovery-run3/recovery-output.txt`

PostgreSQL is stopped before the write is sent, then restarted.

| Step | Expected | Actual |
|---|---|---|
| Booking with DB up (baseline) | 200 | 200 |
| Booking during DB outage | 5xx or connection error | 500 |
| Recovery (3 successful database reads in a row) | Within 180 s | After 10 s |
| Slot before retry | No pre-booking saved | 0 |
| Retry | 200, pending | 200, pending |
| Slot after retry | Exactly 1 pre-booking | 1 |

Earlier attempts (`recovery/` and `recovery-run2/`) did not complete. Their readiness or slot check was faulty: the timeline
request omitted `repeat_frequency` and `repeat_interval`, which returns 500 even with a healthy database
(`docs/team/evidence/area3/2026-11-28-timeline-500/`). They are not evidence of a recovery failure.
