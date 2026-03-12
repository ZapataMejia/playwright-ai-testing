/**
 * Intelligent Test Prioritizer
 *
 * Analyzes `git diff` output to determine which source files changed, maps
 * those changes to test files via the risk mapper, then produces a prioritized
 * execution plan sorted by risk score.
 *
 * This enables CI pipelines to run the most critical tests first, providing
 * faster feedback on high-risk regressions while still executing the full suite.
 *
 * Usage:
 *   npx ts-node --esm src/prioritization/test-prioritizer.ts
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { buildRiskMap, type RiskMapping } from './risk-mapper.js';

export interface PrioritizedPlan {
  timestamp: string;
  totalChangedFiles: number;
  totalTestsToRun: number;
  tiers: PriorityTier[];
  skipped: string[];
}

export interface PriorityTier {
  level: RiskMapping['riskLevel'];
  order: number;
  tests: PrioritizedTest[];
}

export interface PrioritizedTest {
  testFile: string;
  riskScore: number;
  triggeredBy: string;
  reason: string;
}

// ---------------------------------------------------------------------------
// Git integration
// ---------------------------------------------------------------------------

function getChangedFiles(baseBranch: string = 'main'): string[] {
  try {
    const diff = execSync(`git diff --name-only ${baseBranch}...HEAD`, {
      encoding: 'utf-8',
    }).trim();

    if (!diff) {
      const staged = execSync('git diff --name-only --cached', { encoding: 'utf-8' }).trim();
      const unstaged = execSync('git diff --name-only', { encoding: 'utf-8' }).trim();
      return [...new Set([...staged.split('\n'), ...unstaged.split('\n')])].filter(Boolean);
    }

    return diff.split('\n').filter(Boolean);
  } catch {
    console.warn('⚠️  Git diff failed — falling back to all modified files');
    try {
      const status = execSync('git status --porcelain', { encoding: 'utf-8' }).trim();
      return status
        .split('\n')
        .filter(Boolean)
        .map((line) => line.slice(3).trim());
    } catch {
      return [];
    }
  }
}

function discoverTestFiles(testDir: string = 'tests'): string[] {
  if (!fs.existsSync(testDir)) return [];

  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.match(/\.(spec|test)\.(ts|js)$/)) {
        files.push(fullPath);
      }
    }
  };
  walk(testDir);
  return files;
}

// ---------------------------------------------------------------------------
// Prioritization engine
// ---------------------------------------------------------------------------

export function prioritize(
  changedFiles?: string[],
  testFiles?: string[]
): PrioritizedPlan {
  const changed = changedFiles ?? getChangedFiles();
  const tests = testFiles ?? discoverTestFiles();

  console.log(`📊 Analyzing ${changed.length} changed files against ${tests.length} test files …`);

  const riskMap = buildRiskMap(changed, tests);

  const tierMap = new Map<RiskMapping['riskLevel'], PrioritizedTest[]>();
  const scheduledTests = new Set<string>();
  const skipped: string[] = [];

  const sorted = [...riskMap].sort((a, b) => b.riskScore - a.riskScore);

  for (const mapping of sorted) {
    if (mapping.testFiles.length === 0) {
      skipped.push(mapping.sourceFile);
      continue;
    }

    for (const testFile of mapping.testFiles) {
      if (scheduledTests.has(testFile)) continue;
      scheduledTests.add(testFile);

      const tier = tierMap.get(mapping.riskLevel) ?? [];
      tier.push({
        testFile,
        riskScore: mapping.riskScore,
        triggeredBy: mapping.sourceFile,
        reason: mapping.reason,
      });
      tierMap.set(mapping.riskLevel, tier);
    }
  }

  const tierOrder: RiskMapping['riskLevel'][] = ['critical', 'high', 'medium', 'low'];
  const tiers: PriorityTier[] = tierOrder
    .map((level, i) => ({
      level,
      order: i + 1,
      tests: (tierMap.get(level) ?? []).sort((a, b) => b.riskScore - a.riskScore),
    }))
    .filter((t) => t.tests.length > 0);

  const plan: PrioritizedPlan = {
    timestamp: new Date().toISOString(),
    totalChangedFiles: changed.length,
    totalTestsToRun: scheduledTests.size,
    tiers,
    skipped,
  };

  logPlan(plan);
  return plan;
}

/**
 * Get a flat list of test files sorted by priority (highest risk first).
 * Suitable for passing directly to Playwright's --grep or file list.
 */
export function getPrioritizedTestList(plan?: PrioritizedPlan): string[] {
  const p = plan ?? prioritize();
  return p.tiers.flatMap((tier) => tier.tests.map((t) => t.testFile));
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

function logPlan(plan: PrioritizedPlan): void {
  console.log('\n🎯 Test Prioritization Plan');
  console.log('═'.repeat(60));

  for (const tier of plan.tiers) {
    const icon = tier.level === 'critical' ? '🔴' :
                 tier.level === 'high' ? '🟠' :
                 tier.level === 'medium' ? '🟡' : '🟢';

    console.log(`\n${icon} ${tier.level.toUpperCase()} (${tier.tests.length} tests)`);
    for (const test of tier.tests) {
      console.log(`   ├─ ${test.testFile} (score: ${test.riskScore}) ← ${test.triggeredBy}`);
    }
  }

  if (plan.skipped.length > 0) {
    console.log(`\n⏭️  Skipped (no matching tests): ${plan.skipped.join(', ')}`);
  }

  console.log('\n' + '═'.repeat(60));
  console.log(`📋 Total: ${plan.totalTestsToRun} tests from ${plan.totalChangedFiles} changed files`);
}

export function generatePrioritizationReport(plan: PrioritizedPlan): string {
  const lines: string[] = [
    '# Test Prioritization Report',
    '',
    `Generated: ${plan.timestamp}`,
    '',
    `| Metric | Value |`,
    `|--------|-------|`,
    `| Changed files | ${plan.totalChangedFiles} |`,
    `| Tests to run | ${plan.totalTestsToRun} |`,
    `| Skipped files | ${plan.skipped.length} |`,
    '',
  ];

  for (const tier of plan.tiers) {
    lines.push(`## ${tier.level.charAt(0).toUpperCase() + tier.level.slice(1)} Priority`);
    lines.push('');
    lines.push('| Test File | Risk Score | Triggered By |');
    lines.push('|-----------|-----------|-------------|');
    for (const test of tier.tests) {
      lines.push(`| ${test.testFile} | ${test.riskScore} | ${test.triggeredBy} |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// CLI entry point
// ---------------------------------------------------------------------------

const isMainModule = process.argv[1]?.endsWith('test-prioritizer.ts') ||
                      process.argv[1]?.endsWith('test-prioritizer.js');

if (isMainModule) {
  const plan = prioritize();
  const list = getPrioritizedTestList(plan);

  if (list.length > 0) {
    console.log('\nRun prioritized tests with:');
    console.log(`  npx playwright test ${list.join(' ')}`);
  } else {
    console.log('\nNo tests matched the changed files. Running full suite is recommended.');
  }
}
