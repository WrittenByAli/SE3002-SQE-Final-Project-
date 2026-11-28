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

| Metric | Limit | Justification |
|---|---|---|
| p95 latency (`booking_create_ms`) | ≤ 2000 ms | Indico is an intranet/campus app; a 2 s p95 covers cold-cache DB round trips on a dev machine with Docker overhead. WCAG 2.2 "slow connection" target is 3 s; we set a tighter bound for a local stack. |
| p95 latency (`timeline_get_ms`) | ≤ 2000 ms | Same rationale; GET is lighter than POST. |
| Unexpected error rate | ≤ 1 % | Business-rule rejections (418/422) are excluded from the error count since they are correct responses to deliberately invalid inputs. The 1 % allows for rare network glitches on the dev machine. |

---

## 3. k6 results

Script: `tests/team/perf/booking-load.js`
Run command: `bash tests/team/run.sh perf booking-load.js`

### Run 1 — 1 VU, 60 s measured

> **Evidence:** `docs/team/evidence/area3/<date>-k6-1vu/k6-output.txt`

| Metric | Value | Limit | Pass? |
|---|---|---|---|
| `booking_create_ms` p95 | _run tool_ | ≤ 2000 ms | _run_ |
| `timeline_get_ms` p95 | _run tool_ | ≤ 2000 ms | _run_ |
| Unexpected error rate | _run tool_ | ≤ 1 % | _run_ |
| Requests/s | _run tool_ | — | — |

### Run 2 — 1 VU, 60 s measured (repeat, same build)

> **Evidence:** `docs/team/evidence/area3/<date>-k6-1vu-r2/k6-output.txt`

| Metric | Value | Limit | Pass? |
|---|---|---|---|
| `booking_create_ms` p95 | _run tool_ | ≤ 2000 ms | _run_ |
| `timeline_get_ms` p95 | _run tool_ | ≤ 2000 ms | _run_ |
| Unexpected error rate | _run tool_ | ≤ 1 % | _run_ |

### Run 3 — 5 VUs, 60 s measured

> `K6_VUS=5 bash tests/team/run.sh perf booking-load.js`
> **Evidence:** `docs/team/evidence/area3/<date>-k6-5vu/k6-output.txt`

| Metric | Value | Limit | Pass? |
|---|---|---|---|
| `booking_create_ms` p95 | _run tool_ | ≤ 2000 ms | _run_ |
| `timeline_get_ms` p95 | _run tool_ | ≤ 2000 ms | _run_ |
| Unexpected error rate | _run tool_ | ≤ 1 % | _run_ |
| Requests/s | _run tool_ | — | — |

### Run 4 — 5 VUs, 60 s measured (repeat, same build)

> **Evidence:** `docs/team/evidence/area3/<date>-k6-5vu-r2/k6-output.txt`

| Metric | Value | Limit | Pass? |
|---|---|---|---|
| `booking_create_ms` p95 | _run tool_ | ≤ 2000 ms | _run_ |
| Unexpected error rate | _run tool_ | ≤ 1 % | _run_ |

---

## 4. Observations

> Fill after real runs. Compare 1 VU vs 5 VU p95; note whether limits hold under concurrency.

---

## 5. Recovery test

Script: `tests/team/perf/recovery_test.py`
Run command: `python tests/team/perf/recovery_test.py`

> **Evidence:** `docs/team/evidence/area3/<date>-recovery/recovery-output.txt`

| Step | Expected | Actual |
|---|---|---|
| Booking with DB up (baseline) | 200, `is_pending: true` | _run tool_ |
| Booking during DB outage | 5xx or connection error | _run tool_ |
| Booking after DB restart (retry) | 200, `is_pending: true` | _run tool_ |
| Slot timeline after retry | Exactly 1 booking | _run tool_ |

**Duplicate-write protection:** Indico's `RHCreateBooking._process` calls
`Reservation.create_from_data` inside a database transaction. If the transaction does not commit
(DB unavailable), no row is inserted. A retry after recovery creates a fresh row with no
duplicate. The timeline endpoint confirms the slot has exactly one booking.
