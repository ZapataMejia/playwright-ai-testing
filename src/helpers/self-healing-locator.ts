/**
 * Self-Healing Locator Strategy
 *
 * Traditional E2E tests break when selectors change. This module implements a
 * resilient locator cascade that automatically falls through multiple strategies
 * until one resolves. Every resolution is logged so teams can track selector
 * health and proactively update tests before they become fragile.
 *
 * Strategy priority:
 *   1. data-testid  — most stable, explicitly set by developers
 *   2. ARIA role + accessible name — semantically meaningful
 *   3. Text content — visible to users, reasonably stable
 *   4. CSS selector — least stable, last resort
 */

import { type Page, type Locator } from '@playwright/test';

export interface LocatorStrategies {
  testId?: string;
  role?: string;       // "button:Login" → role=button, name=Login
  text?: string;
  css?: string;
}

export interface HealingResult {
  locator: Locator;
  strategy: keyof LocatorStrategies;
  selector: string;
  attempts: StrategyAttempt[];
}

interface StrategyAttempt {
  strategy: keyof LocatorStrategies;
  selector: string;
  found: boolean;
  durationMs: number;
}

const healingLog: HealingResult[] = [];

/**
 * Resolve a locator by trying each strategy in priority order.
 * Returns the first Locator that matches at least one visible element.
 */
export async function selfHealingLocator(
  page: Page,
  strategies: LocatorStrategies,
  { timeout = 5000, strict = false }: { timeout?: number; strict?: boolean } = {}
): Promise<Locator> {
  const attempts: StrategyAttempt[] = [];

  const pipeline: { key: keyof LocatorStrategies; resolve: () => Locator | null }[] = [
    {
      key: 'testId',
      resolve: () =>
        strategies.testId ? page.getByTestId(strategies.testId) : null,
    },
    {
      key: 'role',
      resolve: () => {
        if (!strategies.role) return null;
        const [role, ...nameParts] = strategies.role.split(':');
        const name = nameParts.join(':').trim();
        return page.getByRole(role as any, name ? { name, exact: false } : undefined);
      },
    },
    {
      key: 'text',
      resolve: () =>
        strategies.text ? page.getByText(strategies.text, { exact: false }) : null,
    },
    {
      key: 'css',
      resolve: () =>
        strategies.css ? page.locator(strategies.css) : null,
    },
  ];

  for (const step of pipeline) {
    const start = Date.now();
    const locator = step.resolve();
    if (!locator) {
      attempts.push({
        strategy: step.key,
        selector: strategies[step.key] ?? '',
        found: false,
        durationMs: Date.now() - start,
      });
      continue;
    }

    try {
      await locator.first().waitFor({ state: 'visible', timeout });
      const count = await locator.count();

      if (count > 0) {
        const elapsed = Date.now() - start;
        attempts.push({ strategy: step.key, selector: strategies[step.key]!, found: true, durationMs: elapsed });

        const result: HealingResult = {
          locator: strict ? locator : locator.first(),
          strategy: step.key,
          selector: strategies[step.key]!,
          attempts,
        };

        healingLog.push(result);
        logResolution(result);

        return result.locator;
      }
    } catch {
      attempts.push({
        strategy: step.key,
        selector: strategies[step.key] ?? '',
        found: false,
        durationMs: Date.now() - start,
      });
    }
  }

  const summary = attempts.map((a) => `${a.strategy}=${a.found}`).join(', ');
  throw new Error(
    `Self-healing locator exhausted all strategies. Tried: [${summary}]. ` +
    `Strategies: ${JSON.stringify(strategies)}`
  );
}

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------

function logResolution(result: HealingResult): void {
  const fallback = result.attempts.length > 1;
  const prefix = fallback ? '⚠️  HEALED' : '✅ DIRECT';
  const tried = result.attempts.map((a) => a.strategy).join(' → ');

  console.log(
    `[self-healing] ${prefix} | resolved via "${result.strategy}" (${result.selector}) | chain: ${tried}`
  );

  if (fallback) {
    console.log(
      `[self-healing]   💡 Consider updating the primary locator — the element was found via fallback strategy "${result.strategy}".`
    );
  }
}

/**
 * Returns all healing events accumulated during the test run.
 * Useful for generating a health report at the end of a suite.
 */
export function getHealingLog(): HealingResult[] {
  return [...healingLog];
}

/**
 * Generates a markdown summary of all healing events.
 */
export function generateHealingReport(): string {
  if (healingLog.length === 0) return '# Locator Health Report\n\nNo locator resolutions recorded.';

  const healed = healingLog.filter((r) => r.attempts.length > 1);
  const direct = healingLog.filter((r) => r.attempts.length === 1);

  const lines: string[] = [
    '# Locator Health Report',
    '',
    `| Metric | Count |`,
    `|--------|-------|`,
    `| Total resolutions | ${healingLog.length} |`,
    `| Direct (1st strategy) | ${direct.length} |`,
    `| Healed (fallback) | ${healed.length} |`,
    `| Health score | ${((direct.length / healingLog.length) * 100).toFixed(1)}% |`,
    '',
  ];

  if (healed.length > 0) {
    lines.push('## Healed Locators (need attention)');
    lines.push('');
    lines.push('| Intended | Resolved via | Selector |');
    lines.push('|----------|-------------|----------|');
    for (const h of healed) {
      const intended = h.attempts[0].strategy;
      lines.push(`| ${intended} | ${h.strategy} | \`${h.selector}\` |`);
    }
  }

  return lines.join('\n');
}
