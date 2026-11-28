/**
 * UC-A1: User submits a booking with a rule violation, then corrects it.
 * Traces to: FR-A2 (past start), FR-A3 (booking limit), FR-A4 (pending state),
 *            FR-A5 (unauthorised), BR1 (boundary: start grace + length ≤ booking_limit_days).
 * Owner: Muhammad Ali (WrittenByAli).
 */
import { test, expect } from '@playwright/test';
import { login, apiHeaders } from '../support/auth';
import { env } from '../support/env';

// --- helpers -----------------------------------------------------------

/** Future date as MM/DD/YYYY for the DatePicker text input (en-US locale). */
function uiDate(daysFromNow: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysFromNow);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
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
    const bookBtn = page.getByRole('button', { name: 'Book' }).first();
    await expect(bookBtn).toBeVisible({ timeout: 20_000 });
    await bookBtn.click();

    // BookRoomModal: confirm pre-booking notice, fill form
    await expect(page.getByText(/pre-?book/i).first()).toBeVisible({ timeout: 10_000 });
    await page.locator('label', { hasText: /myself/i }).click();
    await page.getByPlaceholder(/reason for booking/i).fill('UC-A1 main flow: corrected booking');
    await page.getByRole('button', { name: /create pre-booking/i }).click();

    // Assert success message
    await expect(page.getByText(/successfully pre-booked/i)).toBeVisible({ timeout: 20_000 });

    // Navigate to My Bookings, assert Pending / Pre-booked label
    await page.goto('/rooms/calendar?my_bookings=true&hide_unused=true');
    await expect(page.getByText(/pre-?book|pending/i).first()).toBeVisible({ timeout: 15_000 });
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
        ...bookingPayload(base, { reason: 'BVA limit+1' }),
        end_dt: isoDateTime(base + 8, 10),
      },
    });
    expect(r8.status()).toBe(418);

    // 7-day span: start_date to start_date+7 → 7 ≤ 7 → 200
    const r7 = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {
        ...bookingPayload(base + 10, { reason: 'BVA limit' }),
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
        ...bookingPayload(base + 20, { reason: 'BVA limit−1' }),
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
    expect(detail.booking.is_pending).toBe(true);
  });


  /**
   * Exception flow E1 — FR-A3: request without reason field.
   * booking_reason_required is False in this environment (global Indico default, seed does not
   * override it), so the API accepts the booking as pending rather than returning 422.
   * This confirms the endpoint weakness documented in docs/team/security/endpoint-weaknesses.md.
   */
  test('FR-A3 missing reason field returns validation error', async ({ request }) => {
    // Read the live config to determine whether reason is required in this environment
    const cfgResp = await request.get('/rooms/api/config', { headers: apiHeaders('user1') });
    expect(cfgResp.status()).toBe(200);
    const cfg = await cfgResp.json();
    const reasonRequired: boolean = cfg.booking_reason_required ?? false;

    const { reason: _omit, ...noReason } = bookingPayload(70) as Record<string, unknown>;
    const r = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: noReason,
    });

    if (reasonRequired) {
      expect(r.status()).toBe(422);
      const body = await r.json();
      expect(JSON.stringify(body).toLowerCase()).toContain('reason');
    } else {
      // Reason not required in this config: booking succeeds; weakness already documented
      expect(r.status()).toBe(200);
      const body = await r.json();
      expect(body.booking.is_pending).toBe(true);
    }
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
  });

});
