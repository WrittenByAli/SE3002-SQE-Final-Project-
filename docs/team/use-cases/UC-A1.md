# UC-A1: User submits a booking with a rule violation, then corrects it

| Field | Value |
|---|---|
| Author (writes + automates it) | Muhammad Ali (`WrittenByAli`) |
| Actor(s) | `user1` (authenticated booker) |
| Traces to | FR-A2 (past start rejected), FR-A3 (booking limit rejected), FR-A4 (room needing confirmation → pending), FR-A5 (no permission → 403), BR1 (start not in the past, length within `booking_limit_days`) |
| Preconditions | (1) App running at http://localhost:8081, server time zone UTC, seeded with `env-reset`. (2) `user1` can log in. (3) R1: `reservations_need_confirmation = True`, `booking_limit_days = 7`. (4) No grace period is configured; `booking_reason_required = always`. (5) The target slot is free. |
| Postconditions (checkable) | After the corrected request, the booking exists in state **pending** and appears in the user's bookings. A rejected request saves nothing. |
| Playwright test file | `tests/team/e2e/tests/uc-a1-rule-violation-correction.spec.ts` |

With no grace period, "in the past" is decided by **date** in the server's time zone: a start earlier today is accepted.

## Main flow

1. `user1` attempts a booking that starts **yesterday**.
2. System refuses it: *"You cannot create a booking which starts in the past"*. The booking screen does not offer past dates,
   so the server rule is checked against the API that the screen uses, and the screen's prevention is tested separately.
3. `user1` opens `/rooms/`, chooses **tomorrow**, and presses **Search**.
4. System shows R1.
5. `user1` chooses the book control on R1, selects who will use the room, enters a reason and presses **Create Pre-booking**.
6. System confirms the pre-booking; its state is **pending**.
7. `user1` returns to the start page and sees the booking under **Your bookings**. That list shows no status text.

## Alternative flows

- **A1** (from step 1): the period is over the limit (end date = start date + 8). System refuses it and saves nothing.
  `user1` shortens it; a period of start + 7 and one of start + 6 are accepted as pending. On screen, the same violation is
  handled by Usability Task A: the search shows no available space and suggests shortening the range.
- **A2** (from step 1): the end is before the start. System returns a validation error (422). `user1` corrects the times and
  the booking is accepted as pending.

## Exception flows

- **E1** (from step 5): the reason is missing. System returns 422 *"Booking reason not specified"*. Nothing is saved.
- **E2** (from step 5): `user1` requests a **direct** booking of R1, which they have no permission for. System returns 403.
  Nothing is saved.

## Automation map

Tests in `uc-a1-rule-violation-correction.spec.ts` unless another file is named. Server rules are checked through the API;
the "on screen" tests check what the user sees for the same flow.

| Flow | `test()` title | Asserts result | Asserts postcondition |
|---|---|---|---|
| Main | `BR1 EP past-start rejected then corrected booking created as pending` | 418 mentioning "past"; success message on screen | API read-back `is_pending`; entry in "Your bookings" |
| Main, step 2 on screen | `BR1 UI main step 2: a past date cannot be searched` | **Search** is enabled, then disabled after yesterday is entered | none (nothing can be submitted) |
| A1 | `BR1 BVA 8-day span rejected then 6-day accepted as pending` | 418 for +8; 200 pending for +7 and +6 | Nothing saved for the +8 request |
| A1 on screen | `Task A: over-limit range is explained on screen, corrected, then confirmed (BR1)` in `usability.spec.ts` | Warning and suggestion; success message | API `is_pending` |
| A2 | `BR1 schema end-before-start rejected then corrected` | 422, then 200 pending | API read-back `is_pending` |
| A2 on screen | `BR1 UI A2: the time picker keeps the end after the start` | Asking for an earlier end moves the start back, keeping the length | none (an invalid range cannot be formed) |
| E1 | `FR-A3 missing reason field returns validation error` | 422 with the exact message | Nothing saved for the slot |
| E1 on screen | `FR-A3 UI E1: a booking cannot be submitted without a reason` | Submit button disabled until a reason is entered | No create request sent; nothing saved |
| E2 | `FR-A5 unauthorised user gets 403` | 403 | Nothing saved for the slot |
| E2 on screen | `FR-A5 UI E2: user1 is offered pre-booking only, not direct booking` | One booking control (pre-book); no "Create Booking" button | none (nothing is submitted) |

On screen, flows A2, E1 and E2 are **prevented** by the interface, so the server's error messages are never shown there.

## Change history

| Date | Change | Why |
|---|---|---|
| 2026-11-29 | Steps rewritten to match the running screens; API-level flows marked | The booking screen does not allow past dates; the earlier text described screens and messages that do not exist |
| 2026-11-29 | E1 precondition and message corrected; E2 restated as a direct-booking request | Observed server behaviour |
| 2026-11-29 | Added on-screen tests for main step 2, A2, E1 and E2 | Every flow must assert what the user sees |
