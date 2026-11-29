/**
 * Defensive security: access matrix verification for the Room Booking workflows.
 * Checks ≥4 role × action decisions (≥1 allowed, ≥1 denied per role).
 * Traces to: FR-A5 (unauthorised create → 403), FR-B5 (non-moderator cannot approve → 403),
 *            BR4 (can_book / can_prebook), BR2 (can_accept guards).
 * Owner: Muhammad Ali (WrittenByAli).
 * Evidence: access matrix table in docs/team/security.md.
 */
import { test, expect, APIRequestContext } from '@playwright/test';
import { apiHeaders } from '../support/auth';
import { env } from '../support/env';

function roomId(): number { return parseInt(env.ROOM_ID, 10); }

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

async function createPending(request: APIRequestContext, day: number): Promise<number> {
  const r = await request.post('/rooms/api/booking/create', {
    headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
    data: {
      room_id: roomId(),
      start_dt: isoDateTime(day, 9),
      end_dt: isoDateTime(day, 10),
      repeat_frequency: 'NEVER',
      repeat_interval: 0,
      is_prebooking: true,
      reason: 'access-matrix test',
    },
  });
  expect(r.status()).toBe(200);
  return ((await r.json()).booking.id) as number;
}

test.describe('Access matrix: role × action decisions', () => {

  /**
   * Row 1 — user1 × pre-book R1 → ALLOWED (200).
   * user1 has the pre-book permission on the public room that requires confirmation.
   * Verifies BR4 can_prebook = true for user1.
   */
  test('user1 can pre-book R1 (allowed, 200)', async ({ request }) => {
    const r = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {
        room_id: roomId(),
        start_dt: isoDateTime(150, 9),
        end_dt: isoDateTime(150, 10),
        repeat_frequency: 'NEVER', repeat_interval: 0,
        is_prebooking: true,
        reason: 'access-matrix: pre-book allowed',
      },
    });
    expect(r.status()).toBe(200);
    const body = await r.json();
    expect(body.booking.is_pending).toBe(true);
  });

  /**
   * Row 2 — user1 × direct-book R1 → DENIED (403).
   * R1 requires confirmation; user1 holds no can_book permission.
   * Verifies BR4 can_book = false for user1 on R1.
   */
  test('user1 cannot direct-book R1 (denied, 403)', async ({ request }) => {
    const r = await request.post('/rooms/api/booking/create', {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {
        room_id: roomId(),
        start_dt: isoDateTime(151, 9),
        end_dt: isoDateTime(151, 10),
        repeat_frequency: 'NEVER', repeat_interval: 0,
        is_prebooking: false,     // direct booking
        reason: 'access-matrix: direct-book denied',
      },
    });
    expect(r.status()).toBe(403);
  });

  /**
   * Row 3 — user1 × approve own booking → DENIED (403).
   * user1 is the booker, not a moderator; can_accept requires room.can_moderate(user).
   * Verifies BR2 can_accept = false for non-moderator.
   */
  test('user1 cannot approve a booking (denied, 403)', async ({ request }) => {
    const bookingId = await createPending(request, 152);

    const r = await request.post(`/rooms/api/bookings/${bookingId}/approve`, {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: {},
    });
    expect(r.status()).toBe(403);
  });

  /**
   * Row 4 — mgr1 × approve pending booking → ALLOWED (200).
   * mgr1 holds the moderate permission on R1; can_accept = true.
   * Verifies BR2 / FR-B1.
   */
  test('mgr1 can approve a pending booking (allowed, 200)', async ({ request }) => {
    const bookingId = await createPending(request, 153);

    const r = await request.post(`/rooms/api/bookings/${bookingId}/approve`, {
      headers: { ...apiHeaders('mgr1'), 'Content-Type': 'application/json' },
      data: {},
    });
    expect(r.status()).toBe(200);
    const body = await r.json();
    expect(body.booking.is_accepted).toBe(true);
  });

  /**
   * Row 5 — user1 × reject a booking → DENIED (403).
   * Rejection requires can_reject, which requires room.can_moderate(user).
   * Verifies BR3 / FR-B5.
   */
  test('user1 cannot reject a booking (denied, 403)', async ({ request }) => {
    const bookingId = await createPending(request, 154);

    const r = await request.post(`/rooms/api/bookings/${bookingId}/reject`, {
      headers: { ...apiHeaders('user1'), 'Content-Type': 'application/json' },
      data: { reason: 'attempted rejection by non-moderator' },
    });
    expect(r.status()).toBe(403);
  });

  /**
   * Row 6: anonymous POST without a CSRF token is rejected by the session (CSRF) check (400),
   * which runs before any permission check.
   */
  test('anonymous POST without CSRF token cannot create a booking (denied, 400)', async ({ request }) => {
    const r = await request.post('/rooms/api/booking/create', { data: {} });
    expect(r.status()).toBe(400);
    expect((await r.json()).error.message).toContain('problem with your current session');
  });

  /** Row 7: anonymous read of a booking is rejected by authentication. */
  test('anonymous user cannot read a booking (denied)', async ({ request, playwright, baseURL }) => {
    const bookingId = await createPending(request, 156);
    const anonymous = await playwright.request.newContext({ baseURL });
    const r = await anonymous.get(`/rooms/api/bookings/${bookingId}`, { maxRedirects: 0 });
    expect(r.status()).toBe(302);
    expect(r.headers().location).toContain('/login/');
    await anonymous.dispose();
  });

});
