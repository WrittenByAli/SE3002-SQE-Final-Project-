/**
 * Usability task tests, one per workflow, plus a keyboard-only run of Workflow A.
 * Owner: Muhammad Ali (WrittenByAli).
 */
import { test, expect, Page } from '@playwright/test';
import { login, getBooking } from '../support/auth';
import { createPendingBooking, tabTo, timelineIds, uiDate } from '../support/booking';

/** Hovers R1's result card and opens the booking dialog with its icon-only book button. */
async function openBookingDialog(page: Page): Promise<void> {
  const card = page.locator('.ui.card').filter({ hasText: 'R1' });
  await card.hover();
  await card.locator('button:has(i.check.icon)').click();
}

async function fillAndSubmit(page: Page, reason: string): Promise<void> {
  await page.locator('label', { hasText: /myself/i }).click();
  await page.getByPlaceholder('Reason for booking').fill(reason);
  await page.getByRole('button', { name: 'Create Pre-Booking' }).click();
}

async function searchDailyRange(page: Page, firstDay: number, lastDay: number): Promise<void> {
  await page.goto('/rooms/');
  await page.getByText('Daily booking', { exact: true }).click();
  await page.locator('input[data-range-start]').fill(uiDate(firstDay));
  await page.locator('input[data-range-end]').fill(uiDate(lastDay));
  await page.locator('input[data-range-end]').press('Tab');
  await page.getByRole('button', { name: 'Search' }).click();
}

test.describe('Usability task tests', () => {

  test('Task A: over-limit range is explained on screen, corrected, then confirmed (BR1)',
    async ({ page, request }, testInfo) => {
      await login(page, 'user1');

      // 9 calendar days (end - start = 8) is above R1's 7-day limit.
      // The search screen blocks it before a booking can be submitted, and says what to change.
      await searchDailyRange(page, 160, 168);
      await expect(page.getByText('No spaces are available during that time slot')).toBeVisible();
      await expect(page.getByText(/Shorten by \d+ days?/)).toBeVisible();
      await testInfo.attach('over-limit feedback', { body: await page.screenshot(), contentType: 'image/png' });

      // Correct the range (6 calendar days) and complete the task
      await searchDailyRange(page, 160, 165);
      await openBookingDialog(page);
      const created = page.waitForResponse((r) => r.url().includes('/rooms/api/booking/create'));
      await fillAndSubmit(page, 'Task A: corrected');
      const bookingId: number = (await (await created).json()).booking.id;

      await expect(page.getByText(/successfully pre-booked/i)).toBeVisible();
      expect((await getBooking(request, bookingId)).is_pending).toBe(true);
    });

  test('Task B: moderator approves a pending booking from the bookings list', async ({ page, request }, testInfo) => {
    const reason = 'Task B: please approve';
    const bookingId = await createPendingBooking(request, 7, reason);   // own day: no overlapping request

    await login(page, 'mgr1');
    await page.goto('/rooms/calendar?view=list');
    await page.locator('.ui.card').filter({ hasText: reason }).click();
    await expect(page.getByText('Pending Confirmation')).toBeVisible();
    await page.getByRole('button', { name: 'Accept booking' }).click();

    await expect(page.locator('.ui.green.label', { hasText: 'Accepted' })).toBeVisible();
    await testInfo.attach('approval confirmation', { body: await page.screenshot(), contentType: 'image/png' });
    expect((await getBooking(request, bookingId)).is_accepted).toBe(true);
    expect(await timelineIds(request, 7, 'bookings')).toContain(bookingId);
  });

  test('Keyboard only: user1 can search for and pre-book R1', async ({ page, request }, testInfo) => {
    await login(page, 'user1');
    await page.goto('/rooms/');

    const dateInput = page.locator('ind-date-picker input[type="text"]');
    await tabTo(page, dateInput, 'date field', testInfo);
    await page.keyboard.press('Control+a');
    await page.keyboard.type(uiDate(2));
    await tabTo(page, page.getByRole('button', { name: 'Search' }), 'Search button', testInfo);
    await page.keyboard.press('Enter');

    const card = page.locator('.ui.card').filter({ hasText: 'R1' });
    await expect(card).toBeVisible();
    await tabTo(page, card.locator('button:has(i.check.icon)'), 'book button on the R1 card', testInfo);
    await page.keyboard.press('Enter');

    // The radios have no accessible name, so a role+name locator cannot find them.
    await tabTo(page, page.locator('input[type="radio"][value="myself"]'), 'usage radio', testInfo);
    await page.keyboard.press('Space');
    await tabTo(page, page.getByPlaceholder('Reason for booking'), 'reason field', testInfo);
    await page.keyboard.type('Keyboard-only booking');
    await tabTo(page, page.getByRole('button', { name: 'Create Pre-Booking' }), 'submit button', testInfo);
    const created = page.waitForResponse((r) => r.url().includes('/rooms/api/booking/create'));
    await page.keyboard.press('Enter');
    const bookingId: number = (await (await created).json()).booking.id;

    await expect(page.getByText(/successfully pre-booked/i)).toBeVisible();
    expect((await getBooking(request, bookingId)).is_pending).toBe(true);
  });

});
