# Drafts for GitHub (Area 3)

Written by the AI assistant. Issues 2 and 3 below are **not posted**: check and edit them, then post from your own account.
Reproduce each defect yourself before posting it.

---

## Posted

The menu keyboard defect is GitHub issue #16; its fix has its own pull request.

---

## Issue 2: Bookings cannot be opened from the lists with a keyboard

Labels: defect, accessibility. Severity: serious. Priority: medium. Risk: R-05.

**Steps:** log in as a user with a booking, open `/rooms/my-bookings`, press Tab through the page.

**Expected:** each booking card can be focused and opened with Enter.

**Actual:** no card receives focus (focus order attached to the test report).

**Cause (source):** `CalendarListView.jsx` renders `Card` with only `onClick`. By source review, `UpcomingBookings.jsx` has the
same pattern.

**Failing test:** `A11y: a booking in the list opens from the keyboard`.
Output: `docs/team/evidence/area3/2026-11-29-e2e-without-fix/e2e-run.txt`.

---

## Issue 3: Room timeline returns 500 when repeat parameters are omitted

Labels: defect, api. Severity: to be decided by the owner. Risk: R-04.

**Steps:** `GET /rooms/api/rooms/<id>/timeline?start_dt=...&end_dt=...` with a valid token and no `repeat_frequency` or
`repeat_interval`, on a healthy database.

**Expected:** 200 using the declared defaults, or a 422 validation error.

**Actual:** 500. With `repeat_frequency=NEVER&repeat_interval=0` the same request returns 200.

**Possible cause (not verified):** in `RHTimeline`, `repeat_frequency` has `load_default='NEVER'` (a string) while the field
is an enum.

**Evidence:** `docs/team/evidence/area3/2026-11-28-timeline-500/`.
