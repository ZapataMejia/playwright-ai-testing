/**
 * Self-Healing Locator Demo
 *
 * These tests validate that the self-healing locator system works correctly.
 * Each test deliberately uses various selector strategies to show how the
 * locator cascades through data-testid → role → text → CSS when the
 * primary strategy is unavailable.
 */

import { test, expect } from '@playwright/test';
import {
  selfHealingLocator,
  getHealingLog,
  generateHealingReport,
} from '../src/helpers/self-healing-locator';

test.describe('Self-Healing Locators', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto('https://www.saucedemo.com');
  });

  test('resolves via data-testid (primary strategy)', async ({ page }) => {
    const locator = await selfHealingLocator(page, {
      testId: 'username',
      role: 'textbox:Username',
      css: '#user-name',
    });

    await expect(locator).toBeVisible();
    await locator.fill('standard_user');
    await expect(locator).toHaveValue('standard_user');

    const log = getHealingLog();
    const last = log[log.length - 1];
    expect(last.strategy).toBe('testId');
  });

  test('falls back to role when testId is wrong', async ({ page }) => {
    const locator = await selfHealingLocator(page, {
      testId: 'nonexistent-id',
      role: 'textbox:Username',
      css: '#user-name',
    });

    await expect(locator).toBeVisible();
    await locator.fill('healed_user');
    await expect(locator).toHaveValue('healed_user');

    const log = getHealingLog();
    const last = log[log.length - 1];
    expect(last.strategy).not.toBe('testId');
    expect(last.attempts.length).toBeGreaterThan(1);
  });

  test('falls back to text content as third strategy', async ({ page }) => {
    const locator = await selfHealingLocator(page, {
      testId: 'nonexistent',
      role: 'button:Nonexistent',
      text: 'Login',
      css: '#login-button',
    });

    await expect(locator).toBeVisible();

    const log = getHealingLog();
    const last = log[log.length - 1];
    expect(['text', 'css']).toContain(last.strategy);
  });

  test('falls back to CSS selector as last resort', async ({ page }) => {
    const locator = await selfHealingLocator(page, {
      testId: 'does-not-exist',
      role: 'spinbutton:Nothing',
      text: 'ZZZZ_NO_MATCH_ZZZZ',
      css: '#login-button',
    });

    await expect(locator).toBeVisible();

    const log = getHealingLog();
    const last = log[log.length - 1];
    expect(last.strategy).toBe('css');
  });

  test('throws when all strategies fail', async ({ page }) => {
    await expect(
      selfHealingLocator(page, {
        testId: 'ghost',
        role: 'alert:nothing',
        text: 'ABSOLUTELY_NOTHING_MATCHES_THIS',
        css: '#phantom-element-42',
      }, { timeout: 2000 })
    ).rejects.toThrow(/exhausted all strategies/);
  });

  test('complete login flow using self-healing locators', async ({ page }) => {
    const username = await selfHealingLocator(page, {
      testId: 'username',
      css: '#user-name',
    });
    const password = await selfHealingLocator(page, {
      testId: 'password',
      css: '#password',
    });
    const loginBtn = await selfHealingLocator(page, {
      testId: 'login-button',
      role: 'button:Login',
      text: 'Login',
    });

    await username.fill('standard_user');
    await password.fill('secret_sauce');
    await loginBtn.click();

    await expect(page).toHaveURL(/inventory/);
  });

  test.afterAll(() => {
    const report = generateHealingReport();
    console.log('\n' + report);
  });
});
