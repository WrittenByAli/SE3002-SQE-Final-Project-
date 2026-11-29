/**
 * UC-A1: User submits a booking with a rule violation, then corrects it.
 * Traces to: FR-A2 (past start), FR-A3 (booking limit), FR-A4 (pending state),
 *            FR-A5 (unauthorised), BR1 (boundary: start grace + length ≤ booking_limit_days).
 * Owner: Muhammad Ali (WrittenByAli).
 */
import { test, expect, Locator, Page } from '@playwright/test';
import { login, apiHeaders, getBooking } from '../support/auth';
import { env } from '../support/env';
import { timelineIds } from '../support/booking';

// --- helpers -----------------------------------------------------------

/** Future date as DD/MM/YYYY, the format the DatePicker shows for the seeded users. */
function uiDate(daysFromNow: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysFromNow);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/** Future datetime as ISO-8601 string accepted by CreateBookingSchema. */
function isoDateTime(daysFromNow: number, hour = 9): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysFromNow);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const h = String(hour).padStart(2, '0');
  return `${y}-${mo}-${da}T${h}:00:00`;
}

function roomId(): number { return parseInt(env.ROOM_ID, 10); }

function bookingPayload(
  daysFromNow: number,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    room_id: roomId(),
    start_dt: isoDateTime(daysFromNow, 9),
    end_dt: isoDateTime(daysFromNow, 10),
    repeat_frequency: 'NEVER',
    repeat_interval: 0,
    is_prebooking: true,
    reason: 'UC-A1 test',
    ...overrides,
  };
}

// -----------------------------------------------------------------------

test.describe('UC-A1: rule violation then corrected booking', () => {

  /**
   * Main flow — BR1 EP: past start rejected then corrected booking created as pending.
   * UI proof: DatePicker min-date prevents past selection; rule is verified via API.
   * UI correction: submit a valid single-day future booking → pending state shown.
   */
  test('BR1 EP past-start rejected then corrected booking created as pending',
    async ({ page, request }) => {

    // Rule violation via API (UI search button is disabled for past dates)
    const pastResp = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: bookingPayload(-1, { reason: 'past-start rule check' }),
    });
    expect(pastResp.status()).toBe(418);
    const pastBody = await pastResp.json();
    expect(JSON.stringify(pastBody).toLowerCase()).toContain('past');

    // Corrected booking via UI ——————————————————————————————————————
    await login(page, 'user1');
    await page.goto('/rooms/');

    // Set tomorrow's date in the single DatePicker
    const dateInput = page.locator('ind-date-picker input[type="text"]').first();
    await dateInput.click();
    await page.keyboard.press('Control+a');
    await dateInput.fill(uiDate(1));
    await dateInput.press('Tab');

    // Search for available rooms
    await page.getByRole('button', { name: /search/i }).click();

    // R1 is the only seeded room; click its Book button
    // The card's book control is an icon-only button with no accessible name, so no role locator works.
    const card = page.locator('.ui.card').filter({ hasText: 'R1' });
    await card.hover();
    const bookBtn = card.locator('button:has(i.check.icon)');
    await expect(bookBtn).toBeVisible({ timeout: 20_000 });
    await bookBtn.click();

    // BookRoomModal: confirm pre-booking notice, fill form
    await expect(page.getByText(/pre-?book/i).first()).toBeVisible({ timeout: 10_000 });
    await page.locator('label', { hasText: /myself/i }).click();
    await page.getByPlaceholder(/reason for booking/i).fill('UC-A1 main flow: corrected booking');
    const created = page.waitForResponse((r) => r.url().includes('/rooms/api/booking/create'));
    await page.getByRole('button', { name: /create pre-booking/i }).click();
    const bookingId: number = (await (await created).json()).booking.id;

    // Assert success message
    await expect(page.getByText(/successfully pre-booked/i)).toBeVisible({ timeout: 20_000 });

    // Postcondition: persisted as pending
    expect((await getBooking(request, bookingId)).is_pending).toBe(true);

    // The home page "Your bookings" list shows it (that list has no status label)
    await page.goto('/rooms/');
    await expect(page.getByText('UC-A1 main flow: corrected booking')).toBeVisible({ timeout: 15_000 });
  });


  /**
   * Alternative flow A1 — BR1 BVA: 8-day span rejected (limit+1); 6-day accepted (limit−1).
   * booking_limit_days = 7; validation computes (end_date 23:59 − start_date 00:00).days ≤ limit.
   * Slots separated to avoid cross-test conflicts.
   */
  test('BR1 BVA 8-day span rejected then 6-day accepted as pending', async ({ request }) => {
    const base = 40;

    // 8-day span: start_date to start_date+8 → (8+ε).days = 8 > 7 → 418
    const r8 = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {
        ...bookingPayload(base, { reason: 'BVA limit+1' , repeat_frequency: 'DAY', repeat_interval: 1 }),
        end_dt: isoDateTime(base + 8, 10),
      },
    });
    expect(r8.status()).toBe(418);
    expect(await timelineIds(request, base, 'pre_bookings'), 'rejected booking not saved').toHaveLength(0);

    // 7-day span: start_date to start_date+7 → 7 ≤ 7 → 200
    const r7 = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {
        ...bookingPayload(base + 10, { reason: 'BVA limit' , repeat_frequency: 'DAY', repeat_interval: 1 }),
        end_dt: isoDateTime(base + 17, 10),
      },
    });
    expect(r7.status()).toBe(200);
    const body7 = await r7.json();
    expect(body7.booking.is_pending).toBe(true);

    // 6-day span: start_date to start_date+6 → 6 ≤ 7 → 200
    const r6 = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {
        ...bookingPayload(base + 20, { reason: 'BVA limit−1' , repeat_frequency: 'DAY', repeat_interval: 1 }),
        end_dt: isoDateTime(base + 26, 10),
      },
    });
    expect(r6.status()).toBe(200);
    const body6 = await r6.json();
    expect(body6.booking.is_pending).toBe(true);
  });


  /**
   * Alternative flow A2 — BR1 schema: end_dt before start_dt rejected (422); corrected accepted.
   */
  test('BR1 schema end-before-start rejected then corrected', async ({ request }) => {
    const base = 60;

    // end before start → schema validation error (422)
    const rBad = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {
        ...bookingPayload(base),
        start_dt: isoDateTime(base + 1, 10),
        end_dt: isoDateTime(base, 9),       // end < start
      },
    });
    expect(rBad.status()).toBe(422);

    // Corrected: start < end → 200, is_pending: true
    const rOk = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: bookingPayload(base, { reason: 'corrected swap' }),
    });
    expect(rOk.status()).toBe(200);
    const bodyOk = await rOk.json();
    expect(bodyOk.booking.is_pending).toBe(true);

    // Read-back postcondition
    const booking = await request.get(`/rooms/api/bookings/${bodyOk.booking.id}`,
      { headers: apiHeaders('mgr1') });
    expect(booking.status()).toBe(200);
    const detail = await booking.json();
    expect(detail.is_pending).toBe(true);
  });


  /**
   * Exception flow E1: request without a reason.
   * Precondition: booking_reason_required is 'always' (Indico default, not changed by the seed).
   */
  test('FR-A2 missing reason field returns validation error', async ({ request }) => {
    const cfg = await request.get('/rooms/api/config', { headers: apiHeaders('user1') });
    expect((await cfg.json()).booking_reason_required, 'precondition').toBe('always');

    const { reason: _omit, ...noReason } = bookingPayload(70) as Record<string, unknown>;
    const r = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: noReason,
    });

    expect(r.status()).toBe(422);
    expect((await r.json()).webargs_errors).toEqual({ reason: ['Booking reason not specified'] });
    // Postcondition: nothing was saved for the slot
    expect(await timelineIds(request, 70, 'pre_bookings')).toHaveLength(0);
  });


  /**
   * Exception flow E2 — FR-A5: user1 attempts a DIRECT booking (not pre-booking) for R1.
   * R1 has reservations_need_confirmation=True; direct-book permission is denied → 403.
   * Verifies BR4: Room.can_book requires the user to hold the explicit book permission.
   */
  test('FR-A5 unauthorised user gets 403', async ({ request }) => {
    const r = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {
        ...bookingPayload(80),
        is_prebooking: false,     // direct booking: user1 has no can_book permission on R1
        reason: 'direct book attempt',
      },
    });
    expect(r.status()).toBe(403);
    expect(await timelineIds(request, 80, 'pre_bookings'), 'no pending booking').toHaveLength(0);
    expect(await timelineIds(request, 80, 'bookings'), 'no accepted booking').toHaveLength(0);
  });

});

/** What the user sees for the flows above whose server rules are checked through the API. */
test.describe('UC-A1 on screen', () => {

  /** Searches for a day and returns R1's result card. */
  async function searchDay(page: Page, daysFromNow: number): Promise<Locator> {
    await login(page, 'user1');
    await page.goto('/rooms/');
    const date = page.locator('ind-date-picker input[type="text"]');
    await date.fill(uiDate(daysFromNow));
    await date.press('Tab');
    await page.getByRole('button', { name: 'Search' }).click();
    const card = page.locator('.ui.card').filter({ hasText: 'R1' });
    await expect(card).toBeVisible();
    return card;
  }

  test('BR1 UI main step 2: a past date cannot be searched', async ({ page }) => {
    await login(page, 'user1');
    await page.goto('/rooms/');
    const search = page.getByRole('button', { name: 'Search' });
    await expect(search).toBeEnabled();

    const date = page.locator('ind-date-picker input[type="text"]');
    await date.fill(uiDate(-1));
    await date.press('Tab');

    await expect(search).toBeDisabled();
  });

  test('BR1 UI A2: the time picker keeps the end after the start', async ({ page }) => {
    await login(page, 'user1');
    await page.goto('/rooms/');
    const times = page.locator('.ui.search.dropdown > input.search');
    await expect(times).toHaveCount(2);

    const enter = async (index: number, value: string) => {
      await times.nth(index).click();
      await times.nth(index).fill(value);
      await times.nth(index).press('Enter');
      await page.keyboard.press('Escape');
    };
    await enter(0, '10:00');
    await enter(1, '12:00');
    await expect(times.nth(0)).toHaveValue('10:00');
    await expect(times.nth(1)).toHaveValue('12:00');

    // Ask for an end before the start: the picker moves the start back and keeps the 2 hour length
    await enter(1, '09:00');

    await expect(times.nth(1)).toHaveValue('09:00');
    await expect(times.nth(0)).toHaveValue('07:00');
  });

  test('FR-A2 UI E1: a booking cannot be submitted without a reason', async ({ page, request }) => {
    let createRequests = 0;
    page.on('request', (r) => { if (r.url().includes('/rooms/api/booking/create')) createRequests += 1; });

    const day = 6;   // no other test books this day
    const before = await timelineIds(request, day, 'pre_bookings');
    const card = await searchDay(page, day);
    await card.hover();
    await card.locator('button:has(i.check.icon)').click();
    await page.locator('label', { hasText: /myself/i }).click();

    const submit = page.getByRole('button', { name: 'Create Pre-booking' });
    await expect(submit).toBeDisabled();
    expect(createRequests, 'nothing sent').toBe(0);
    expect(await timelineIds(request, day, 'pre_bookings'), 'nothing new saved').toEqual(before);

    // The disabled button is caused by the missing reason, not by another empty field
    await page.getByPlaceholder('Reason for booking').fill('now with a reason');
    await expect(submit).toBeEnabled();
  });

  test('FR-A5 UI E2: user1 is offered pre-booking only, not direct booking', async ({ page }) => {
    const card = await searchDay(page, 1);
    await card.hover();

    const bookControls = card.locator('button:has(i.check.icon)');
    await expect(bookControls).toHaveCount(1);
    await expect(bookControls).toHaveClass(/orange/);   // the pre-book control; direct booking is not offered

    await bookControls.click();
    await expect(page.getByRole('button', { name: 'Create Pre-booking' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create Booking', exact: true })).toHaveCount(0);
  });

});
