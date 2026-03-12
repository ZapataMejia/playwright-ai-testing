/**
 * Risk Mapper
 *
 * Maps source files to their associated test files and assigns risk scores
 * based on heuristics: file type, path depth, business-critical keywords,
 * and recent change frequency.
 *
 * The mapping is convention-based:
 *   src/foo/bar.ts  →  tests/foo/bar.spec.ts  (mirror structure)
 *   src/foo/bar.ts  →  tests/bar.spec.ts      (flat structure)
 *
 * Risk scoring factors:
 *   - Authentication / payment / checkout paths → high risk
 *   - API routes / database models → high risk
 *   - UI components → medium risk
 *   - Utilities / helpers → low risk
 */

export interface RiskMapping {
  sourceFile: string;
  testFiles: string[];
  riskScore: number;   // 0–100
  riskLevel: 'critical' | 'high' | 'medium' | 'low';
  reason: string;
}

export interface FileTestMapping {
  pattern: RegExp;
  testGlob: string;
}

const RISK_KEYWORDS: Record<string, { score: number; level: RiskMapping['riskLevel'] }> = {
  auth:       { score: 95, level: 'critical' },
  login:      { score: 95, level: 'critical' },
  payment:    { score: 95, level: 'critical' },
  checkout:   { score: 90, level: 'critical' },
  security:   { score: 90, level: 'critical' },
  password:   { score: 90, level: 'critical' },
  session:    { score: 85, level: 'critical' },
  token:      { score: 85, level: 'critical' },
  api:        { score: 75, level: 'high' },
  database:   { score: 75, level: 'high' },
  model:      { score: 70, level: 'high' },
  migration:  { score: 70, level: 'high' },
  route:      { score: 65, level: 'high' },
  middleware:  { score: 65, level: 'high' },
  cart:       { score: 80, level: 'high' },
  order:      { score: 80, level: 'high' },
  component:  { score: 45, level: 'medium' },
  page:       { score: 50, level: 'medium' },
  form:       { score: 55, level: 'medium' },
  layout:     { score: 35, level: 'medium' },
  style:      { score: 20, level: 'low' },
  util:       { score: 25, level: 'low' },
  helper:     { score: 25, level: 'low' },
  config:     { score: 40, level: 'medium' },
  constant:   { score: 15, level: 'low' },
  type:       { score: 10, level: 'low' },
};

/**
 * Calculate a risk score for a given source file path.
 */
export function calculateRisk(filePath: string): Pick<RiskMapping, 'riskScore' | 'riskLevel' | 'reason'> {
  const lower = filePath.toLowerCase();
  let maxScore = 20;
  let reason = 'default baseline score';

  for (const [keyword, meta] of Object.entries(RISK_KEYWORDS)) {
    if (lower.includes(keyword) && meta.score > maxScore) {
      maxScore = meta.score;
      reason = `path contains "${keyword}"`;
    }
  }

  // Boost score for files deep in the tree (likely core business logic)
  const depth = filePath.split('/').length;
  if (depth > 4) maxScore = Math.min(100, maxScore + 5);

  // Boost score for certain extensions
  if (lower.endsWith('.sql') || lower.endsWith('.prisma')) {
    maxScore = Math.min(100, maxScore + 10);
    reason += ' + database schema file';
  }

  const riskLevel: RiskMapping['riskLevel'] =
    maxScore >= 85 ? 'critical' :
    maxScore >= 60 ? 'high' :
    maxScore >= 35 ? 'medium' :
    'low';

  return { riskScore: maxScore, riskLevel, reason };
}

/**
 * Find test files that correspond to a given source file.
 * Uses convention-based mapping with multiple strategies.
 */
export function findRelatedTests(
  sourceFile: string,
  allTestFiles: string[]
): string[] {
  const baseName = sourceFile
    .replace(/^src\//, '')
    .replace(/\.(ts|tsx|js|jsx)$/, '');

  const candidates = [
    `tests/${baseName}.spec.ts`,
    `tests/${baseName}.test.ts`,
    `tests/${baseName.split('/').pop()}.spec.ts`,
    `tests/${baseName.split('/').pop()}.test.ts`,
  ];

  const related: string[] = [];

  for (const testFile of allTestFiles) {
    const normalizedTest = testFile.replace(/\\/g, '/');

    if (candidates.some((c) => normalizedTest.endsWith(c))) {
      related.push(testFile);
      continue;
    }

    const sourceModule = baseName.split('/').pop()?.toLowerCase() ?? '';
    if (sourceModule && normalizedTest.toLowerCase().includes(sourceModule)) {
      related.push(testFile);
    }
  }

  return [...new Set(related)];
}

/**
 * Build a complete risk mapping for a set of changed files.
 */
export function buildRiskMap(
  changedFiles: string[],
  allTestFiles: string[]
): RiskMapping[] {
  return changedFiles.map((sourceFile) => {
    const risk = calculateRisk(sourceFile);
    const testFiles = findRelatedTests(sourceFile, allTestFiles);

    return {
      sourceFile,
      testFiles,
      ...risk,
    };
  });
}
