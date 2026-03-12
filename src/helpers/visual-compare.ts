/**
 * Visual AI Comparison Engine
 *
 * Captures baseline and actual screenshots, then performs pixel-level diffing
 * with configurable tolerance. Uses pixelmatch under the hood — the same engine
 * trusted by Chromium's layout test infrastructure.
 *
 * Workflow:
 *   1. Capture baseline screenshots (`captureBaseline`)
 *   2. On subsequent runs, capture actual screenshots and compare (`compareScreenshots`)
 *   3. Review the diff image and structured report
 */

import * as fs from 'fs';
import * as path from 'path';
import { type Page } from '@playwright/test';

export interface VisualComparisonResult {
  name: string;
  passed: boolean;
  mismatchPercentage: number;
  mismatchPixels: number;
  totalPixels: number;
  threshold: number;
  baselinePath: string;
  actualPath: string;
  diffPath: string;
  dimensions: { width: number; height: number };
}

export interface VisualCompareOptions {
  threshold?: number;        // Pixel matching tolerance (0–1). Default 0.1
  antialiasing?: boolean;    // Detect and ignore antialiasing differences
  screenshotDir?: string;    // Root directory for screenshots
  fullPage?: boolean;        // Capture full scrollable page
}

const DEFAULT_OPTIONS: Required<VisualCompareOptions> = {
  threshold: 0.1,
  antialiasing: true,
  screenshotDir: 'screenshots',
  fullPage: true,
};

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

/**
 * Capture a baseline screenshot for future comparisons.
 */
export async function captureBaseline(
  page: Page,
  name: string,
  options?: VisualCompareOptions
): Promise<string> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const baselineDir = path.join(opts.screenshotDir, 'baseline');
  ensureDir(baselineDir);

  const filePath = path.join(baselineDir, `${name}.png`);
  await page.screenshot({ path: filePath, fullPage: opts.fullPage });
  console.log(`📸 Baseline saved: ${filePath}`);
  return filePath;
}

/**
 * Capture an actual screenshot and compare it against the stored baseline.
 * Generates a diff image highlighting mismatched pixels in red.
 */
export async function compareScreenshots(
  page: Page,
  name: string,
  options?: VisualCompareOptions
): Promise<VisualComparisonResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const baselineDir = path.join(opts.screenshotDir, 'baseline');
  const actualDir = path.join(opts.screenshotDir, 'actual');
  const diffDir = path.join(opts.screenshotDir, 'diff');
  ensureDir(actualDir);
  ensureDir(diffDir);

  const baselinePath = path.join(baselineDir, `${name}.png`);
  const actualPath = path.join(actualDir, `${name}.png`);
  const diffPath = path.join(diffDir, `${name}.png`);

  if (!fs.existsSync(baselinePath)) {
    throw new Error(
      `No baseline found for "${name}". Run with --update-snapshots first.\n` +
      `Expected: ${baselinePath}`
    );
  }

  await page.screenshot({ path: actualPath, fullPage: opts.fullPage });

  const { PNG } = await import('pngjs');
  const pixelmatch = (await import('pixelmatch')).default;

  const baselineImg = PNG.sync.read(fs.readFileSync(baselinePath));
  const actualImg = PNG.sync.read(fs.readFileSync(actualPath));

  const { width, height } = baselineImg;

  if (actualImg.width !== width || actualImg.height !== height) {
    console.warn(
      `⚠️  Dimension mismatch for "${name}": ` +
      `baseline=${width}x${height}, actual=${actualImg.width}x${actualImg.height}. ` +
      `Resizing comparison to smaller dimensions.`
    );
  }

  const compareWidth = Math.min(width, actualImg.width);
  const compareHeight = Math.min(height, actualImg.height);
  const diffImg = new PNG({ width: compareWidth, height: compareHeight });

  const mismatchPixels = pixelmatch(
    baselineImg.data,
    actualImg.data,
    diffImg.data,
    compareWidth,
    compareHeight,
    {
      threshold: opts.threshold,
      includeAA: !opts.antialiasing,
      alpha: 0.3,
      diffColor: [255, 0, 0],
      diffColorAlt: [0, 255, 0],
    }
  );

  fs.writeFileSync(diffPath, PNG.sync.write(diffImg));

  const totalPixels = compareWidth * compareHeight;
  const mismatchPercentage = (mismatchPixels / totalPixels) * 100;
  const passed = mismatchPercentage <= (opts.threshold * 100);

  const result: VisualComparisonResult = {
    name,
    passed,
    mismatchPercentage: Math.round(mismatchPercentage * 100) / 100,
    mismatchPixels,
    totalPixels,
    threshold: opts.threshold,
    baselinePath,
    actualPath,
    diffPath,
    dimensions: { width: compareWidth, height: compareHeight },
  };

  logResult(result);
  return result;
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

function logResult(result: VisualComparisonResult): void {
  const icon = result.passed ? '✅' : '❌';
  console.log(
    `${icon} Visual compare "${result.name}": ` +
    `${result.mismatchPercentage}% different (${result.mismatchPixels}/${result.totalPixels} pixels) ` +
    `[threshold: ${result.threshold * 100}%]`
  );
  if (!result.passed) {
    console.log(`   Diff saved: ${result.diffPath}`);
  }
}

/**
 * Generate a markdown report of all visual comparison results.
 */
export function generateVisualReport(results: VisualComparisonResult[]): string {
  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;

  const lines: string[] = [
    '# Visual Regression Report',
    '',
    `| Metric | Value |`,
    `|--------|-------|`,
    `| Total comparisons | ${results.length} |`,
    `| Passed | ${passed} |`,
    `| Failed | ${failed} |`,
    '',
    '## Details',
    '',
    '| Screenshot | Status | Mismatch | Threshold |',
    '|-----------|--------|----------|-----------|',
  ];

  for (const r of results) {
    const status = r.passed ? '✅ Pass' : '❌ Fail';
    lines.push(`| ${r.name} | ${status} | ${r.mismatchPercentage}% | ${r.threshold * 100}% |`);
  }

  return lines.join('\n');
}
