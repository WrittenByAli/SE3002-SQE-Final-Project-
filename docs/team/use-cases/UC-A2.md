# UC-A2: User views booking status after a moderator decision (keyboard only)

| Field | Value |
|---|---|
| Author (writes + automates it) | Muhammad Ali (`WrittenByAli`) |
| Actor(s) | `user1` (booker, keyboard only); `mgr1` (moderator; the decision is set up through the API) |
| Traces to | FR-B1 (approve → accepted), FR-B2 (reject → rejected), BR3 (pending → accepted / rejected / cancelled) |
| Preconditions | (1) App running at http://localhost:8081 and seeded with `env-reset`. (2) `user1` can log in. (3) A booking of R1 by `user1` exists. (4) For the main flow and A1, `mgr1` has already approved or rejected it. |
| Postconditions (checkable) | The booking dialog shows the current status. The API read-back shows the same state. The room timeline lists an accepted booking under `bookings`, a pending one under `pre_bookings`, and a rejected or cancelled one under neither. |
| Playwright test file | `tests/team/e2e/tests/uc-a2-booking-status-keyboard.spec.ts` |

## Main flow (approved)

1. `user1` logs in using the keyboard.
2. `user1` opens the booking link `/rooms/booking/<id>`, the link Indico includes in booking emails.
3. System opens the **Booking Details** dialog showing status **Accepted**.
4. `user1` presses **Escape**.
5. System closes the dialog.

## Alternative flows

- **A1** (from step 2): the booking was **rejected**. The dialog shows **Rejected**, and the rejection reason can be read
  without a mouse. The timeline no longer lists the booking.
- **A2** (from step 2): the booking is still **pending**. The dialog shows **Pending Confirmation**. `user1` tabs to
  **Cancel booking**, presses Enter, tabs to the confirming button and presses Enter. The dialog shows **Cancelled** and the
  slot is released.

## Exception flows (the user does not reach the goal through the application's navigation)

- **E1** (after step 1): `user1` tries to reach the bookings through the **menu (☰) → My Bookings**. If the menu button or the
  entry cannot receive focus, the user cannot get there. Original Indico fails this (A11Y-1); the accessibility override fixes it.
- **E2** (after step 1): `user1` opens **My bookings** and tries to open a booking from its card. The card cannot receive
  focus, so the booking does not open. **This still fails** (A11Y-2).

## Automation map

| Flow | `test()` title | Asserts shown result | Asserts postcondition |
|---|---|---|---|
| Main | `BR3 pending→accepted: user1 sees the accepted status` | "Accepted" label; Escape closes the dialog | API `is_accepted`; timeline `bookings` contains the id |
| A1 | `BR3 pending→rejected: user1 sees the rejected status` | "Rejected" label | API `is_rejected` and rejection reason; timeline does not contain the id |
| A1 (reason) | `A11y: the rejection reason can be read without a mouse` | Reason text visible using Tab only | none |
| A2 | `BR3 pending: user1 sees the status and cancels with the keyboard` | "Pending Confirmation", then "Cancelled"; Tab reaches both buttons | API `is_cancelled`; timeline `pre_bookings` no longer contains the id |
| E1 | `A11y: the Room Booking menu and "My Bookings" work from the keyboard` | Menu and entry reached by Tab and used with Enter; URL shows My Bookings | none |
| E2 | `A11y: a booking in the list opens from the keyboard` | Card reached by Tab; Enter opens the dialog | none |

E1 and E2 assert what a keyboard user **should** be able to do. A failing run means the exception flow occurred.
E2 fails in the current build and is kept failing as the record of the open defect.

## Change history

| Date | Change | Why |
|---|---|---|
| 2026-11-29 | Entry point changed from a "My bookings" navigation link to the booking link; removed the "Room timeline" screen step; the timeline is checked through the API | The running app has no "My bookings" link in its navigation bar (it is inside the ☰ menu), and booking cards cannot be opened by keyboard |
| 2026-11-29 | FR-B3 and FR-B5 removed from the trace | No UC-A2 test exercises them; FR-B5 is covered by the access matrix |
