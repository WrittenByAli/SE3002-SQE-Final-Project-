/**
 * Lighthouse (accessibility, best practices, SEO) on each use case's key screen, logged in.
 * An audit, not a pass/fail gate: each test checks the intended screen was audited and saves the raw reports.
 * Output: tests/team/reports/e2e/lighthouse/<AXE_LABEL>/<screen>.{json,html}
 * Owner: Muhammad Ali (WrittenByAli).
 */
import * as fs from 'fs';
import * as path from 'path';
import { test, expect, chromium, BrowserContext, Page, TestInfo } from '@playwright/test';
import { login } from '../support/auth';
import { createPendingBooking } from '../support/booking';

const OUT = path.resolve(__dirname, '..', '..', 'reports', 'e2e', 'lighthouse', process.env.AXE_LABEL || 'current');
const PORT = 9222;

/** A logged-in browser whose default context Lighthouse can drive over the debugging port. */
async function loggedInBrowser(baseURL: string, dir: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await chromium.launchPersistentContext(dir, {
    baseURL, args: [`--remote-debugging-port=${PORT}`], viewport: { width: 1280, height: 720 },
  });
  const page = context.pages()[0] ?? await context.newPage();
  await login(page, 'user1');
  return { context, page };
}

async function audit(url: string, screen: string, testInfo: TestInfo): Promise<void> {
  const { default: lighthouse, desktopConfig } = await import('lighthouse');
  const result = await lighthouse(url, {
    port: PORT,
    output: ['json', 'html'],
    onlyCategories: ['accessibility', 'best-practices', 'seo'],
    disableStorageReset: true,   // keep the session cookie
  }, desktopConfig);
  expect(result, 'Lighthouse returned a result').toBeTruthy();
  expect(result!.lhr.runtimeError, 'Lighthouse loaded the page').toBeFalsy();
  expect(result!.lhr.finalDisplayedUrl, 'audited the app screen, not the login page').not.toContain('/login');

  const [json, html] = result!.report as string[];
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${screen}.json`), json);
  fs.writeFileSync(path.join(OUT, `${screen}.html`), html);
  await testInfo.attach(`${screen}.html`, { body: html, contentType: 'text/html' });
}

test.describe('Lighthouse audits', () => {

  test('lighthouse: booking search screen (UC-A1)', async ({ baseURL }, testInfo) => {
    const { context } = await loggedInBrowser(baseURL!, testInfo.outputPath('profile'));
    try {
      await audit(`${baseURL}/rooms/book`, 'search-form', testInfo);
    } finally {
      await context.close();
    }
  });

  test('lighthouse: booking details screen (UC-A2)', async ({ baseURL, playwright }, testInfo) => {
    const request = await playwright.request.newContext({ baseURL });
    const id = await createPendingBooking(request, 5, 'lighthouse booking');
    await request.dispose();

    const { context } = await loggedInBrowser(baseURL!, testInfo.outputPath('profile'));
    try {
      await audit(`${baseURL}/rooms/booking/${id}`, 'booking-details', testInfo);
    } finally {
      await context.close();
    }
  });

});
