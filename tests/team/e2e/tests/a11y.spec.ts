/**
 * axe-core scan of the key screens of both workflows. This is an audit, not a pass/fail gate:
 * each test checks that the intended screen was scanned and saves the full axe result as JSON.
 * Output: tests/team/reports/e2e/axe/<AXE_LABEL>/<screen>.json (AXE_LABEL defaults to "current").
 * Owner: Muhammad Ali (WrittenByAli).
 */
import * as fs from 'fs';
import * as path from 'path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, Page, TestInfo } from '@playwright/test';
import { login } from '../support/auth';
import { createPendingBooking } from '../support/booking';

const OUT = path.resolve(__dirname, '..', '..', 'reports', 'e2e', 'axe', process.env.AXE_LABEL || 'current');
const REASON = 'axe scan booking';
let bookingId: number;

async function scan(page: Page, screen: string, testInfo: TestInfo): Promise<void> {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.passes.length, 'axe evaluated the page').toBeGreaterThan(0);
  fs.mkdirSync(OUT, { recursive: true });
  const json = JSON.stringify(result, null, 2);
  fs.writeFileSync(path.join(OUT, `${screen}.json`), json);
  await testInfo.attach(`${screen}.json`, { body: json, contentType: 'application/json' });
  await page.screenshot({ path: path.join(OUT, `${screen}.png`) });
}

test.describe('axe-core scans', () => {

  test.beforeAll(async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL });
    bookingId = await createPendingBooking(request, 4, REASON);
    await request.dispose();
  });

  test('axe: booking search form (workflow A)', async ({ page }, testInfo) => {
    await login(page, 'user1');
    await page.goto('/rooms/');
    await expect(page.getByRole('button', { name: 'Search' })).toBeVisible();
    await expect(page.getByText('Your bookings')).toBeVisible();
    await scan(page, '1-search-form', testInfo);
  });

  test('axe: room results and booking dialog (workflow A)', async ({ page }, testInfo) => {
    await login(page, 'user1');
    await page.goto('/rooms/');
    await page.getByRole('button', { name: 'Search' }).click();
    const card = page.locator('.ui.card').filter({ hasText: 'R1' });
    await expect(card).toBeVisible();
    await scan(page, '2-room-results', testInfo);

    await card.hover();
    await card.locator('button:has(i.check.icon)').click();
    await expect(page.getByPlaceholder('Reason for booking')).toBeVisible();
    await page.waitForTimeout(500); // let the dialog's fade-in finish, or contrast is measured mid-animation
    await scan(page, '3-booking-dialog', testInfo);
  });

  test('axe: my bookings list', async ({ page }, testInfo) => {
    await login(page, 'user1');
    await page.goto('/rooms/my-bookings');
    await expect(page.locator('.ui.card').filter({ hasText: REASON })).toBeVisible();
    await scan(page, '4-my-bookings', testInfo);
  });

  test('axe: booking details dialog for the moderator (workflow B)', async ({ page }, testInfo) => {
    await login(page, 'mgr1');
    await page.goto(`/rooms/booking/${bookingId}`);
    await expect(page.getByRole('button', { name: 'Accept booking' })).toBeVisible();
    await page.waitForTimeout(500);
    await scan(page, '5-moderator-details', testInfo);
  });

});
