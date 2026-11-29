/**
 * UC-A2: user views booking status after a moderator decision, using the keyboard only.
 * Traces to: FR-B1 (approve), FR-B2 (reject), BR3 (pending -> accepted / rejected / cancelled).
 * Owner: Muhammad Ali (WrittenByAli).
 *
 * The status flows enter through /rooms/booking/<id>, the link Indico puts in its booking emails.
 * The A11y tests assert what a keyboard user should be able to do; a failure is a defect in the screen.
 */
import { test, expect, APIRequestContext, Locator, Page } from '@playwright/test';
import { login, apiHeaders, getBooking } from '../support/auth';
import { createPendingBooking, tabTo, timelineIds } from '../support/booking';

async function moderate(request: APIRequestContext, id: number, action: 'approve' | 'reject', data: object) {
  const r = await request.post(`/rooms/api/bookings/${id}/${action}`, { headers: apiHeaders('mgr1'), data });
  expect(r.status()).toBe(200);
}

/** Opens the booking link as user1 and returns the details dialog. */
async function openBookingLink(page: Page, id: number): Promise<Locator> {
  await login(page, 'user1');
  await page.goto(`/rooms/booking/${id}`);
  const dialog = page.locator('.ui.modal').filter({ hasText: 'Booking Details' });
  await expect(dialog).toBeVisible();
  return dialog;
}

const statusLabel = (dialog: Locator, text: string): Locator => dialog.locator('.ui.label', { hasText: text });

test.describe('UC-A2: view booking status (keyboard only)', () => {

  test('BR3 pending→accepted: user1 sees the accepted status', async ({ page, request }) => {
    const id = await createPendingBooking(request, 90, 'UC-A2 main');
    await moderate(request, id, 'approve', {});

    const dialog = await openBookingLink(page, id);
    await expect(statusLabel(dialog, 'Accepted')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    expect((await getBooking(request, id)).is_accepted).toBe(true);
    expect(await timelineIds(request, 90, 'bookings')).toContain(id);
  });

  test('BR3 pending→rejected: user1 sees the rejected status', async ({ page, request }) => {
    const id = await createPendingBooking(request, 100, 'UC-A2 A1');
    await moderate(request, id, 'reject', { reason: 'UC-A2 A1 rejection reason' });

    const dialog = await openBookingLink(page, id);
    await expect(statusLabel(dialog, 'Rejected')).toBeVisible();

    const booking = await getBooking(request, id);
    expect(booking.is_rejected).toBe(true);
    expect(booking.rejection_reason).toBe('UC-A2 A1 rejection reason');
    expect(await timelineIds(request, 100, 'bookings')).not.toContain(id);
    expect(await timelineIds(request, 100, 'pre_bookings')).not.toContain(id);
  });

  test('BR3 pending: user1 sees the status and cancels with the keyboard', async ({ page, request }, testInfo) => {
    const id = await createPendingBooking(request, 110, 'UC-A2 A2');

    const dialog = await openBookingLink(page, id);
    await expect(statusLabel(dialog, 'Pending Confirmation')).toBeVisible();
    expect(await timelineIds(request, 110, 'pre_bookings')).toContain(id);

    await tabTo(page, dialog.getByRole('button', { name: 'Cancel booking' }), 'Cancel booking', testInfo);
    await page.keyboard.press('Enter');
    const confirm = page.locator('.ui.modal').filter({ hasText: 'Confirm cancellation' });
    await tabTo(page, confirm.getByRole('button', { name: 'Cancel booking' }), 'confirm cancel', testInfo);
    await page.keyboard.press('Enter');

    await expect(statusLabel(dialog, 'Cancelled')).toBeVisible();
    expect((await getBooking(request, id)).is_cancelled).toBe(true);
    expect(await timelineIds(request, 110, 'pre_bookings')).not.toContain(id);
  });

  test('A11y: the Room Booking menu and "My Bookings" work from the keyboard', async ({ page }, testInfo) => {
    await login(page, 'user1');
    await page.goto('/rooms/');
    await expect(page.getByRole('button', { name: 'Search' })).toBeVisible();

    const order: string[] = [];
    let menuFocused = false;
    for (let i = 0; i < 40 && !menuFocused; i++) {
      await page.keyboard.press('Tab');
      const focus = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const isControl = el.matches('a, button, [role="button"], [tabindex]');
        return {
          label: `${el.tagName} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}"`,
          isMenu: isControl && !!el.querySelector('i.bars.icon'),
        };
      });
      order.push(`${i + 1}. ${focus.label}`);
      menuFocused = focus.isMenu;
    }
    await testInfo.attach('focus order', { body: order.join('\n'), contentType: 'text/plain' });
    expect(menuFocused, `Menu button never receives focus:\n${order.join('\n')}`).toBe(true);

    await page.keyboard.press('Enter');
    await tabTo(page, page.locator('.ui.sidebar a.item', { hasText: 'My Bookings' }), 'My Bookings', testInfo);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/my_bookings=true/);
  });

  test('A11y: a booking in the list opens from the keyboard', async ({ page, request }, testInfo) => {
    const reason = 'UC-A2 keyboard list entry';
    await createPendingBooking(request, 3, reason);

    await login(page, 'user1');
    await page.goto('/rooms/my-bookings');
    const card = page.locator('.ui.card').filter({ hasText: reason });
    await expect(card).toBeVisible();
    await tabTo(page, card, 'booking card', testInfo);
    await page.keyboard.press('Enter');

    await expect(page.locator('.ui.modal').filter({ hasText: 'Booking Details' })).toBeVisible();
  });

  test('A11y: the rejection reason can be read without a mouse', async ({ page, request }) => {
    const id = await createPendingBooking(request, 120, 'UC-A2 reason visibility');
    await moderate(request, id, 'reject', { reason: 'Room needed for an exam' });

    const dialog = await openBookingLink(page, id);
    await expect(statusLabel(dialog, 'Rejected')).toBeVisible();
    const reason = page.getByText('Room needed for an exam').first();
    for (let i = 0; i < 40 && !(await reason.isVisible()); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(reason, 'Rejection reason never appears for a keyboard user').toBeVisible({ timeout: 2_000 });
  });

});
