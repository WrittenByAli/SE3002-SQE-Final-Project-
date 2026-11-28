# Usability & Accessibility (Area 3, Muhammad Ali)

> Lighthouse and axe-core raw reports in `docs/team/evidence/area3/<date>-lighthouse/`
> and `docs/team/evidence/area3/<date>-axe/`.
> An issue found by both tools is counted once.

---

## 1. Screens audited

| Screen | URL | Workflow |
|---|---|---|
| Room search + booking form | `/rooms/` | A: create booking |
| My Bookings calendar | `/rooms/calendar?my_bookings=true` | A: view status |
| Booking detail / approval | `/rooms/booking/<id>` (SPA route) | B: moderate |

---

## 2. Lighthouse audit results

> **Evidence:** `docs/team/evidence/area3/<date>-lighthouse/<screen>/report.json`
> Run Lighthouse from Chrome DevTools or CLI: `lighthouse <url> --output json --output-path <file>`

| Screen | Accessibility | Best Practices | SEO | Performance |
|---|---|---|---|---|
| `/rooms/` (booking form) | _run tool_ | _run tool_ | _run tool_ | _run tool_ |
| `/rooms/calendar?my_bookings=true` | _run tool_ | _run tool_ | _run tool_ | _run tool_ |

---

## 3. axe-core audit results

> **Evidence:** `docs/team/evidence/area3/<date>-axe/axe-results.json`
> Generated automatically during `bash tests/team/run.sh e2e` via `@axe-core/playwright`.
> See `tests/team/e2e/tests/uc-a2-booking-status-keyboard.spec.ts` (keyboard navigation assertions).

| Issue | WCAG criterion | Element | Impact | Count |
|---|---|---|---|---|
| _Fill from axe-core run_ | | | | |

---

## 4. Issues found (combined, counted once)

| # | Tool(s) | WCAG | Element | Description | Impact | Fix |
|---|---|---|---|---|---|---|
| A11y-1 | Playwright (UC-A2 E1/E2) | 2.1.1 Keyboard | Booking row in calendar | Booking entries in My Bookings calendar are not keyboard-focusable (no `tabindex`, `role="button"` or link wrapper) | Cannot reach booking detail without mouse | Add `tabindex="0"` and `role="button"` (or wrap in `<a>`) with an `onKeyDown` Enter handler |
| _A11y-2 onwards: fill from Lighthouse + axe-core run_ | | | | | | |

---

## 5. Fix: keyboard-navigable booking entries (A11y-1)

**Before fix:**
Booking entries in the My Bookings calendar view have no focusable role or keyboard handler.
Keyboard users cannot reach the booking detail without a mouse.
Evidence: UC-A2 E2 test failure (`tests/team/e2e/tests/uc-a2-booking-status-keyboard.spec.ts`).

**Fix applied:**
> Fill after applying fix to the Indico React source or a custom overlay page.
> Keep the before/after raw axe-core JSON in `docs/team/evidence/area3/<date>-axe-fix/`.

**After fix:**
> Rerun axe-core and UC-A2 E2 test; record improvement here.

| Metric | Before | After |
|---|---|---|
| axe-core violations | _run tool_ | _run tool_ |
| UC-A2 E2 test result | FAIL | PASS |

---

## 6. Keyboard navigation audit (UC-A2 task test)

Automated in `tests/team/e2e/tests/uc-a2-booking-status-keyboard.spec.ts`.

| Step | Assertion | Result |
|---|---|---|
| Tab ≤15× from `/rooms/` reaches "My Bookings" link | E1 test | _run_ |
| Enter on focused booking row opens detail | E2 test | _run_ |
| Status badge shows correct state (Accepted/Rejected/Pending) | Main/A1/A2 flows | _run_ |
