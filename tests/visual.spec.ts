/**
 * Visual Regression Tests
 *
 * Uses the custom visual comparison engine to detect pixel-level UI changes.
 * On first run, baselines are captured. On subsequent runs, screenshots are
 * compared against baselines and a diff image is generated for any mismatches.
 *
 * Run `npm run visual:baseline` to establish baselines.
 * Run `npm run visual:compare` to compare against them.
 */

import { test, expect } from '@playwright/test';
import {
  captureBaseline,
  compareScreenshots,
  generateVisualReport,
  type VisualComparisonResult,
} from '../src/helpers/visual-compare';
import * as fs from 'fs';

const results: VisualComparisonResult[] = [];
const isBaseline = process.env.UPDATE_SNAPSHOTS === 'true' ||
                   process.argv.includes('--update-snapshots');

test.describe('Visual Regression', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto('https://www.saucedemo.com');
  });

  test('login page - full page visual', async ({ page }) => {
    if (isBaseline) {
      await captureBaseline(page, 'login-page');
      return;
    }

    const result = await compareScreenshots(page, 'login-page', {
      threshold: 0.1,
      fullPage: true,
    });
    results.push(result);
    expect(result.passed, `Visual diff: ${result.mismatchPercentage}% mismatch`).toBeTruthy();
  });

  test('login page - form area only', async ({ page }) => {
    const form = page.locator('#login_button_container');
    await form.waitFor({ state: 'visible' });

    if (isBaseline) {
      await captureBaseline(page, 'login-form', { fullPage: false });
      return;
    }

    const result = await compareScreenshots(page, 'login-form', {
      threshold: 0.1,
      fullPage: false,
    });
    results.push(result);
    expect(result.passed, `Visual diff: ${result.mismatchPercentage}% mismatch`).toBeTruthy();
  });

  test('login error state visual', async ({ page }) => {
    await page.locator('[data-test="login-button"]').click();
    await page.locator('[data-test="error"]').waitFor({ state: 'visible' });

    if (isBaseline) {
      await captureBaseline(page, 'login-error');
      return;
    }

    const result = await compareScreenshots(page, 'login-error', {
      threshold: 0.15,
      fullPage: true,
    });
    results.push(result);
    expect(result.passed, `Visual diff: ${result.mismatchPercentage}% mismatch`).toBeTruthy();
  });

  test('inventory page after login', async ({ page }) => {
    await page.locator('[data-test="username"]').fill('standard_user');
    await page.locator('[data-test="password"]').fill('secret_sauce');
    await page.locator('[data-test="login-button"]').click();
    await page.waitForURL(/inventory/);

    if (isBaseline) {
      await captureBaseline(page, 'inventory-page');
      return;
    }

    const result = await compareScreenshots(page, 'inventory-page', {
      threshold: 0.1,
      fullPage: true,
    });
    results.push(result);
    expect(result.passed, `Visual diff: ${result.mismatchPercentage}% mismatch`).toBeTruthy();
  });

  test.afterAll(() => {
    if (results.length > 0) {
      const report = generateVisualReport(results);
      console.log('\n' + report);

      const reportPath = 'test-results/visual-report.md';
      fs.mkdirSync('test-results', { recursive: true });
      fs.writeFileSync(reportPath, report, 'utf-8');
    }
  });
});
