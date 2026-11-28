// Test-data and keyboard helpers shared by the Area 3 specs.
import { APIRequestContext, expect, Locator, Page, TestInfo } from '@playwright/test';
import { apiHeaders } from './auth';
import { env } from './env';

export const roomId = (): number => parseInt(env.ROOM_ID, 10);

function futureDate(daysFromNow: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysFromNow);
  return d;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** YYYY-MM-DD, as used by the API. */
export function isoDate(daysFromNow: number): string {
  const d = futureDate(daysFromNow);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** DD/MM/YYYY, the format the date pickers show for the seeded users. */
export function uiDate(daysFromNow: number): string {
  const d = futureDate(daysFromNow);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Creates a pending booking as user1 through the API and returns its id. */
export async function createPendingBooking(
  request: APIRequestContext, daysFromNow: number, reason: string,
): Promise<number> {
  const r = await request.post('/rooms/api/booking/create', {
    headers: apiHeaders('user1'),
    data: {
      room_id: roomId(),
      start_dt: `${isoDate(daysFromNow)}T09:00:00`,
      end_dt: `${isoDate(daysFromNow)}T10:00:00`,
      repeat_frequency: 'NEVER',
      repeat_interval: 0,
      is_prebooking: true,
      reason,
    },
  });
  expect(r.status()).toBe(200);
  return (await r.json()).booking.id as number;
}

/** Reservation ids shown for one day in a timeline group ('bookings' = accepted, 'pre_bookings' = pending). */
export async function timelineIds(
  request: APIRequestContext, daysFromNow: number, group: 'bookings' | 'pre_bookings',
): Promise<number[]> {
  const day = isoDate(daysFromNow);
  const r = await request.get(
    `/rooms/api/rooms/${roomId()}/timeline?start_dt=${day}T00:00:00&end_dt=${day}T23:59:00`
      + '&repeat_frequency=NEVER&repeat_interval=0',
    { headers: apiHeaders('user1') });
  expect(r.status()).toBe(200);
  const byDate: Record<string, { reservation: { id: number } }[]> = (await r.json()).availability[group];
  return Object.values(byDate).flat().map((occ) => occ.reservation.id);
}

async function describeFocus(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return 'BODY';
    const label = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.textContent || '';
    return `${el.tagName}${el.getAttribute('type') ? `[${el.getAttribute('type')}]` : ''} "${label.trim().slice(0, 40)}"`;
  });
}

/**
 * Presses Tab until `target` itself has focus. Attaches the focus order to the report, and fails
 * with that order when the target is not reached within `max` presses.
 */
export async function tabTo(
  page: Page, target: Locator, name: string, testInfo: TestInfo, max = 60,
): Promise<void> {
  await expect(target, `${name} must be on screen`).toHaveCount(1);
  const order: string[] = [];
  let reached = false;
  for (let i = 0; i < max && !reached; i++) {
    await page.keyboard.press('Tab');
    order.push(`${i + 1}. ${await describeFocus(page)}`);
    reached = await target.evaluate((el) => el === document.activeElement);
  }
  await testInfo.attach(`focus order to ${name}`, { body: order.join('\n'), contentType: 'text/plain' });
  expect(reached, `${name} not reached in ${max} Tab presses. Focus order:\n${order.join('\n')}`).toBe(true);
}
