# Usability and accessibility (Area 3, Muhammad Ali)

Tools: axe-core 4.14.1 (`@axe-core/playwright`), Lighthouse 13.6.0 (desktop preset, signed in), and Playwright keyboard tests.
Raw reports, never edited: `docs/team/evidence/area3/2026-11-28-a11y-before/` and `.../2026-11-28-a11y-after/`.
An issue reported by both tools is counted once.

Rerun: `bash tests/team/run.sh env-reset`, then `AXE_LABEL=<label> bash tests/team/run.sh e2e tests/a11y.spec.ts tests/lighthouse.spec.ts`.
Output goes to `tests/team/reports/e2e/{axe,lighthouse}/<label>/`.
The scan tests are audits: they fail only if the intended screen could not be scanned.

---

## 1. Usability task tests

Spec: `tests/team/e2e/tests/usability.spec.ts`. Results: `docs/team/evidence/area3/2026-11-29-e2e-without-fix/e2e-run.txt`.

| Task | Workflow | What is asserted | Result |
|---|---|---|---|
| A: book with a range above the limit, correct it, succeed | A | The search screen shows "No spaces are available during that time slot" and "Shorten by N days"; after correction, success message and API `is_pending` | Passed |
| B: approve from the bookings list | B | "Accepted" label; API `is_accepted`; slot booked on the timeline | Passed |
| Keyboard only: search and pre-book R1 | A | Tab reaches date, Search, book button, usage radio, reason and submit; Enter submits; API `is_pending`. Focus orders are attached to the HTML report | Passed |

Observations:
- Task A: the over-limit request is stopped at the search screen, so the server's limit message is never shown there. The
  screen's suggestion does say how to correct the range, but it does not mention that a 7-day limit exists.
- **Possible inconsistency, to confirm:** for a 9-day range the screen suggests shortening by 2 days (to 7 days), while the API
  accepted an 8-day range (end date = start date + 7) in the UC-A1 boundary test. Search an 8-day range in the UI before logging it.
- The book control on the room card is an icon-only button that shows on hover. It is reachable by keyboard but has no name.

---

## 2. Screens scanned

| # | Screen | axe | Lighthouse |
|---|---|---|---|
| 1 | Booking search form `/rooms/book` (**screen chosen for the fix**) | yes | yes |
| 2 | Room results | yes | no |
| 3 | Booking dialog | yes | no |
| 4 | My bookings list | yes | no |
| 5 | Booking details (moderator for axe, booker for Lighthouse) | yes | yes |

Lighthouse was run on the two screens that have their own URL.

---

## 3. Before and after

### Lighthouse scores

| Screen | Category | Before | After |
|---|---|---|---|
| Search form | Accessibility | 74 | 91 |
| Search form | Best practices | 100 | 100 |
| Search form | SEO | 42 | 50 |
| Booking details | Accessibility | 71 | 88 |
| Booking details | Best practices | 100 | 100 |
| Booking details | SEO | 42 | 50 |

SEO failures that remain (`is-crawlable`, `meta-description`, `crawlable-anchors`) concern search engines. This is a signed-in
booking application, so we do not treat the first two as defects.

### axe: rules violated / affected elements

| Screen | Before | After |
|---|---|---|
| 1 Search form | 10 / 30 | 5 / 19 |
| 2 Room results | 10 / 29 | 7 / 24 |
| 3 Booking dialog | 10 / 45 | 7 / 38 |
| 4 My bookings | 10 / 26 | 7 / 21 |
| 5 Booking details | 9 / 46 | 4 / 35 |

Screens 2 to 5 improved because they share the header and form controls. The affected-element counts include the moderate
`region` rule, which makes up much of each total. Element counts also depend on how many bookings are on the page, so compare
them only between runs with the same data (the two folders named above). Other runs give other totals; the rule counts and
Lighthouse score of the search form were the same (10 to 5 rules, 74 to 91) in the two full-suite runs of section 5.

---

## 4. Issues (combined, counted once)

Severity is axe's impact level; for keyboard findings it is our rating. All link to risk **R-05**.

| ID | Found by | WCAG | Element | User impact | Severity | Fix (done or proposed) | Status |
|---|---|---|---|---|---|---|---|
| A11Y-1 | Keyboard test | 2.1.1, 4.1.2 | Menu button (☰) is a `div` with a click handler; "My Bookings" and the other entries are `a` without `href` (`SidebarMenu.jsx`) | A keyboard user cannot open the menu or reach My Bookings through it | Serious (ours) | Role, tab stop, name and Enter/Space support | **Fixed** by override (issue #16) |
| A11Y-2 | Keyboard test | 2.1.1 | Booking cards in the list (`CalendarListView.jsx`), and by source review the "Your bookings" items (`UpcomingBookings.jsx`), have only `onClick` | A keyboard user cannot open a booking from these lists; only the direct booking link works | Serious (ours) | Make each card a link to `/rooms/booking/<id>` | Open |
| A11Y-3 | axe + Lighthouse (`label`) | 4.1.2 | Booking-type radios, time fields, usage radios | Screen readers announce unnamed controls | Critical | Associate labels, name the time fields | **Fixed** on the search form (5 to 0); 1 element remains on screens 2, 3, 4 |
| A11Y-4 | axe (`label-title-only`) | best practice | Date field | The field is named only by a title or placeholder | Serious | `aria-label` | **Fixed** |
| A11Y-5 | axe + Lighthouse (`image-alt`) | 1.1.1 | Header logo and avatar images | Images are announced by file name or not at all | Critical | `alt` text; empty `alt` for the avatar | **Fixed** |
| A11Y-6 | axe + Lighthouse (`link-name`) | 2.4.4, 4.1.2 | Logo link | The link has no purpose text | Serious | Fixed by the logo `alt` | **Fixed** |
| A11Y-7 | axe + Lighthouse (`aria-required-children`) | 1.3.1 | User menu with `role="listbox"` | Assistive technology gets a broken list structure | Critical | Not targeted directly; it cleared in the after-scan, probably because of the avatar `alt` (not verified) | No longer reported |
| A11Y-8 | axe + Lighthouse (`aria-input-field-name`) | 4.1.2 | The same user menu | The control has no name | Serious | Name it, and use a button or menu role | Open |
| A11Y-9 | axe + Lighthouse (`button-name`) | 4.1.2 | Icon-only buttons, including the book, details and favourite buttons on the room card | Users cannot tell what each button does | Critical | `aria-label` on each button | Open |
| A11Y-10 | axe (`aria-command-name`) | 4.1.2 | Controls in the filter bar | Commands have no name | Serious | Add accessible names | Open |
| A11Y-11 | axe + Lighthouse (`color-contrast`) | 1.4.3 | White text on the green menu bar, among others | Hard to read with low vision | Serious | Darken the green or the text to at least 4.5:1 | Open |
| A11Y-12 | axe + Lighthouse (`heading-order`) | best practice | Carousel and dialog headings | Heading navigation skips levels | Moderate | Use sequential heading levels | Open (Lighthouse showed it on the search form only after the fix; axe reported it there both before and after) |
| A11Y-13 | axe + Lighthouse (`landmark-one-main`), axe (`region`) | best practice | Page layout | No main landmark to jump to | Moderate | Add a `main` element | Open |

---

## 5. The fix

| Item | Detail |
|---|---|
| Screen | Booking search form |
| File | `infra/indico-containers/indico-prod/customization/js/sqe-rb-a11y.js`, mounted in `docker-compose.yml` |
| Mechanism | Indico's `CUSTOMIZATION_DIR/js`, which adds the script to Indico pages. The script acts only on `/rooms` paths |
| Delivery | Its own pull request, which fixes issue #16. The file and the compose mount arrive with that PR |
| Why an override | The container runs Indico's prebuilt JavaScript, so a source change would need a full front-end rebuild |
| Limitation | It patches the rendered page. A permanent fix belongs in `SidebarMenu.jsx` and `BookingBootstrapForm.jsx` and could be broken by changes to Indico's markup |
| Proof | Same tests, both after `env-reset`: without the override 29 pass and 2 fail (`2026-11-29-e2e-without-fix/`); with it 30 pass and 1 fails (`2026-11-29-e2e-with-fix/`, in the fix PR). The A11Y-1 keyboard test is the one that changes. axe and Lighthouse results above |

---

## 6. Release criterion

**EC2** requires 0 critical or high axe violations on both workflow screens. **Not met:** after the fix, axe still reports
serious and critical rules (A11Y-8 to A11Y-11, and A11Y-3 on the booking dialog). Recommendation: hold on EC2 until
A11Y-9 and A11Y-11 and the remaining unnamed controls are fixed.
