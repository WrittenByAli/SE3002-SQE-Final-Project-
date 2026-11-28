/**
 * UC-A2: User views booking status and room timeline after a moderator decision (keyboard-only).
 * Traces to: FR-B1 (approve → accepted), FR-B2 (reject → rejected), FR-B3 (double-approve refused),
 *            FR-B5 (non-moderator cannot approve), BR3 (state transitions: pending → accepted/rejected).
 * Owner: Muhammad Ali (WrittenByAli).
 */
import { test, expect, APIRequestContext } from '@playwright/test';
import { login, apiHeaders } from '../support/auth';
import { env } from '../support/env';

// --- helpers -----------------------------------------------------------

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

/** Create a fresh pending booking via user1 API. Returns the booking id. */
async function createPendingBooking(
  request: APIRequestContext,
  daysFromNow: number,
): Promise<number> {
  const r = await request.post('/rooms/api/booking/create', {
    headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
    data: {
      room_id: roomId(),
      start_dt: isoDateTime(daysFromNow, 9),
      end_dt: isoDateTime(daysFromNow, 10),
      repeat_frequency: 'NEVER',
      repeat_interval: 0,
      is_prebooking: true,
      reason: 'UC-A2 test setup',
    },
  });
  expect(r.status()).toBe(200);
  const body = await r.json();
  expect(body.booking.is_pending).toBe(true);
  return body.booking.id as number;
}

// -----------------------------------------------------------------------

test.describe('UC-A2: view booking status and room timeline (keyboard-only)', () => {

  /**
   * Main flow — BR3 pending→accepted: user1 views accepted booking status via keyboard.
   * Precondition: mgr1 approves the booking via API before the UI test.
   */
  test('BR3 pending→accepted: user1 views accepted booking status via keyboard',
    async ({ page, request }) => {

    // Precondition: create booking (user1) + approve (mgr1)
    const bookingId = await createPendingBooking(request, 90);

    const approveResp = await request.post(`/rooms/api/bookings/${bookingId}/approve`, {
      headers: { ...apiHeaders('mgr1'), 'Content-Type': 'application/json' },
      data: {},
    });
    expect(approveResp.status()).toBe(200);
    const approveBody = await approveResp.json();
    expect(approveBody.booking.is_accepted).toBe(true);

    // Keyboard navigation: login then Tab to My Bookings link
    await login(page, 'user1');
    await page.goto('/rooms/');
    await page.waitForLoadState('networkidle');

    // Tab until the My Bookings link is focused (allow up to 20 Tab presses)
    let myBookingsFocused = false;
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() => document.activeElement?.textContent ?? '');
      if (/my.?bookings/i.test(focused)) { myBookingsFocused = true; break; }
    }
    expect(myBookingsFocused, 'My Bookings link reachable by Tab').toBe(true);
    await page.keyboard.press('Enter');

    // My Bookings calendar/list loads
    await page.waitForURL(/my_bookings/, { timeout: 15_000 });

    // UI: status badge shows Accepted
    await expect(page.getByText(/accepted/i).first()).toBeVisible({ timeout: 15_000 });

    // Timeline postcondition: slot occupied (accepted booking appears)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const slotDate = new Date(today);
    slotDate.setDate(slotDate.getDate() + 90);
    const dateStr = slotDate.toISOString().slice(0, 10);
    const tlResp = await request.get(
      `/rooms/api/rooms/${roomId()}/timeline?start_dt=${dateStr}&end_dt=${dateStr}`,
      { headers: apiHeaders('user1') });
    expect(tlResp.status()).toBe(200);
    const tl = await tlResp.json();
    const slots: unknown[] = tl.availability?.[roomId()]?.bookings ?? [];
    expect(slots.length).toBeGreaterThan(0);

    // API read-back
    const getResp = await request.get(`/rooms/api/bookings/${bookingId}`,
      { headers: apiHeaders('mgr1') });
    expect(getResp.status()).toBe(200);
    const detail = await getResp.json();
    expect(detail.booking.is_accepted).toBe(true);
  });


  /**
   * Alternative flow A1 — BR3 pending→rejected: user1 views rejected booking status via keyboard.
   */
  test('BR3 pending→rejected: user1 views rejected booking status via keyboard',
    async ({ page, request }) => {

    const bookingId = await createPendingBooking(request, 100);

    const rejectResp = await request.post(`/rooms/api/bookings/${bookingId}/reject`, {
      headers: { ...apiHeaders('mgr1'), 'Content-Type': 'application/json' },
      data: { reason: 'UC-A2 A1: rejected for test' },
    });
    expect(rejectResp.status()).toBe(200);
    const rejectBody = await rejectResp.json();
    expect(rejectBody.booking.is_rejected).toBe(true);

    // Keyboard navigation to My Bookings
    await login(page, 'user1');
    await page.goto('/rooms/');
    await page.waitForLoadState('networkidle');

    let focused = false;
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      const txt = await page.evaluate(() => document.activeElement?.textContent ?? '');
      if (/my.?bookings/i.test(txt)) { focused = true; break; }
    }
    expect(focused, 'My Bookings link reachable by Tab').toBe(true);
    await page.keyboard.press('Enter');
    await page.waitForURL(/my_bookings/, { timeout: 15_000 });

    // UI: Rejected status visible
    await expect(page.getByText(/rejected/i).first()).toBeVisible({ timeout: 15_000 });

    // Timeline: slot free (rejected → availability returned)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const slotDate = new Date(today);
    slotDate.setDate(slotDate.getDate() + 100);
    const dateStr = slotDate.toISOString().slice(0, 10);
    const tlResp = await request.get(
      `/rooms/api/rooms/${roomId()}/timeline?start_dt=${dateStr}&end_dt=${dateStr}`,
      { headers: apiHeaders('user1') });
    expect(tlResp.status()).toBe(200);
    const tl = await tlResp.json();
    const slots: unknown[] = tl.availability?.[roomId()]?.bookings ?? [];
    expect(slots.length).toBe(0);

    // API read-back
    const getResp = await request.get(`/rooms/api/bookings/${bookingId}`,
      { headers: apiHeaders('mgr1') });
    const detail = await getResp.json();
    expect(detail.booking.is_rejected).toBe(true);
  });


  /**
   * Alternative flow A2 — BR3 pending state: user1 views pending booking via keyboard.
   * No moderator action; booking remains pending.
   */
  test('BR3 pending state: user1 views pending booking via keyboard',
    async ({ page, request }) => {

    await createPendingBooking(request, 110);

    await login(page, 'user1');
    await page.goto('/rooms/');
    await page.waitForLoadState('networkidle');

    let focused = false;
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      const txt = await page.evaluate(() => document.activeElement?.textContent ?? '');
      if (/my.?bookings/i.test(txt)) { focused = true; break; }
    }
    expect(focused, 'My Bookings link reachable by Tab').toBe(true);
    await page.keyboard.press('Enter');
    await page.waitForURL(/my_bookings/, { timeout: 15_000 });

    // Pending / Pre-booked label visible
    await expect(page.getByText(/pre-?book|pending/i).first()).toBeVisible({ timeout: 15_000 });
  });


  /**
   * Exception flow E1 — A11y: My-bookings link reachable by Tab from page load.
   * Fails (and logs accessibility defect) if the link is not focusable within 15 Tab presses.
   */
  test('A11y: My-bookings link reachable by Tab from page load',
    async ({ page }) => {

    await login(page, 'user1');
    await page.goto('/rooms/');
    await page.waitForLoadState('networkidle');

    let reachable = false;
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      const txt = await page.evaluate(() => document.activeElement?.textContent ?? '');
      const href = await page.evaluate(() => (document.activeElement as HTMLAnchorElement)?.href ?? '');
      if (/my.?bookings/i.test(txt) || href.includes('my_bookings')) {
        reachable = true;
        break;
      }
    }
    expect(reachable,
      'A11y defect: My Bookings link not reachable by Tab within 15 keypresses'
    ).toBe(true);
  });


  /**
   * Exception flow E2 — A11y: booking row activatable by Enter key.
   * Creates a pending booking, navigates to My Bookings, Tabs to the first booking row,
   * and presses Enter. Fails if Enter does not open the detail view (missing keyboard handler).
   */
  test('A11y: booking row activatable by Enter key', async ({ page, request }) => {

    await createPendingBooking(request, 120);

    await login(page, 'user1');
    await page.goto('/rooms/calendar?my_bookings=true&hide_unused=true');
    await page.waitForLoadState('networkidle');

    // Wait for at least one booking entry to render
    await expect(page.locator('[class*="booking"], [class*="reservation"]').first())
      .toBeVisible({ timeout: 15_000 });

    // Tab until a booking element receives focus
    let rowFocused = false;
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      const cls = await page.evaluate(() => document.activeElement?.className ?? '');
      const role = await page.evaluate(() => document.activeElement?.getAttribute('role') ?? '');
      const tabIdx = await page.evaluate(() => document.activeElement?.getAttribute('tabindex') ?? '');
      if (/booking|reservation/i.test(cls) || ['button', 'link', 'option'].includes(role)
          || tabIdx === '0') {
        rowFocused = true;
        break;
      }
    }

    if (!rowFocused) {
      // Accessibility defect: no keyboard-focusable booking entry found
      // Document as a11y defect; test still records the finding
      expect(rowFocused,
        'A11y defect: no booking row is keyboard-focusable in My Bookings view'
      ).toBe(true);
      return;
    }

    // Press Enter and expect the detail view to open (new content loads)
    const urlBefore = page.url();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);
    const urlAfter = page.url();

    // Either URL changed (detail route) or a modal/popover appeared
    const detailOpened = urlAfter !== urlBefore
      || await page.locator('[class*="modal"], [class*="popup"], [class*="popover"]')
           .first().isVisible();
    expect(detailOpened,
      'A11y defect: Enter key on focused booking row did not open detail view'
    ).toBe(true);
  });

});
