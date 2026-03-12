/**
 * AI-Powered Test Generator
 *
 * Crawls a target URL with Playwright, extracts interactive elements (forms,
 * buttons, links, inputs), then feeds the structured page analysis to an AI
 * client that generates complete Playwright .spec.ts files.
 *
 * Usage:
 *   npx ts-node --esm src/generators/test-generator.ts [url]
 *
 * The generator outputs files to tests/ai-generated.spec.ts by default.
 */

import { chromium } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';
import { createAIClient, type AIClient, type PageAnalysis, type PageElement } from './ai-client.js';

dotenv.config();

// ---------------------------------------------------------------------------
// Page Crawler — extracts structured data from a live page
// ---------------------------------------------------------------------------

async function crawlPage(url: string): Promise<PageAnalysis> {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log(`🔍 Crawling ${url} ...`);
  await page.goto(url, { waitUntil: 'networkidle' });

  const title = await page.title();

  const extractElements = (selector: string): Promise<PageElement[]> =>
    page.$$eval(selector, (nodes) =>
      nodes.map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: (el as HTMLInputElement).type || undefined,
        id: el.id || undefined,
        name: (el as HTMLInputElement).name || undefined,
        className: el.className || undefined,
        text: el.textContent?.trim().slice(0, 80) || undefined,
        placeholder: (el as HTMLInputElement).placeholder || undefined,
        role: el.getAttribute('role') || undefined,
        href: (el as HTMLAnchorElement).href || undefined,
        testId: el.getAttribute('data-testid') || el.getAttribute('data-test-id') || undefined,
      }))
    );

  const [buttons, links, inputs, headings] = await Promise.all([
    extractElements('button, [role="button"], input[type="submit"]'),
    extractElements('a[href]'),
    extractElements('input, textarea, select'),
    extractElements('h1, h2, h3'),
  ]);

  const forms = await page.$$eval('form', (formNodes) =>
    formNodes.map((form) =>
      Array.from(form.querySelectorAll('input, textarea, select')).map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: (el as HTMLInputElement).type || undefined,
        id: el.id || undefined,
        name: (el as HTMLInputElement).name || undefined,
        className: el.className || undefined,
        text: undefined,
        placeholder: (el as HTMLInputElement).placeholder || undefined,
        role: el.getAttribute('role') || undefined,
        href: undefined,
        testId: el.getAttribute('data-testid') || el.getAttribute('data-test-id') || undefined,
      }))
    )
  );

  await browser.close();

  const analysis: PageAnalysis = { url, title, forms, buttons, links, inputs, headings };
  console.log(
    `✅ Found: ${forms.length} forms, ${buttons.length} buttons, ${links.length} links, ${inputs.length} inputs`
  );
  return analysis;
}

// ---------------------------------------------------------------------------
// Prompt builder — turns structured analysis into an AI prompt
// ---------------------------------------------------------------------------

function buildPrompt(analysis: PageAnalysis): string {
  return [
    'Generate a complete Playwright test file (.spec.ts) for the following page.',
    'Requirements:',
    '- Use @playwright/test imports',
    '- Use self-healing locators from ../src/helpers/self-healing-locator',
    '- Use SmartDataGenerator from ../src/data/smart-data-generator',
    '- Cover form submissions, button interactions, navigation, and accessibility',
    '- Include positive and negative scenarios',
    '- Add meaningful assertions',
    '',
    'Page analysis:',
    '```json',
    JSON.stringify(analysis, null, 2),
    '```',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// File writer
// ---------------------------------------------------------------------------

function writeSpecFile(code: string, outputPath: string): void {
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(outputPath, code, 'utf-8');
  console.log(`📝 Generated test file: ${outputPath}`);
}

// ---------------------------------------------------------------------------
// Main orchestration
// ---------------------------------------------------------------------------

export async function generateTests(
  url: string,
  outputPath: string = 'tests/ai-generated.spec.ts',
  client?: AIClient
): Promise<string> {
  const ai = client ?? createAIClient();

  const analysis = await crawlPage(url);
  const prompt = buildPrompt(analysis);

  console.log('🤖 Generating test code via AI …');
  const response = await ai.complete({ prompt, maxTokens: 4096, temperature: 0.2 });

  console.log(`   Model: ${response.model}  |  Tokens: ${response.usage.completionTokens}`);

  let code = response.content;
  const fenced = code.match(/```(?:typescript|ts)?\n([\s\S]*?)```/);
  if (fenced) code = fenced[1];

  writeSpecFile(code, outputPath);
  return code;
}

// ---------------------------------------------------------------------------
// CLI entry point
// ---------------------------------------------------------------------------

const isMainModule = process.argv[1]?.endsWith('test-generator.ts') ||
                      process.argv[1]?.endsWith('test-generator.js');

if (isMainModule) {
  const url = process.argv[2] || process.env.BASE_URL || 'https://www.saucedemo.com';
  const output = process.argv[3] || 'tests/ai-generated.spec.ts';

  generateTests(url, output)
    .then(() => console.log('✨ Done!'))
    .catch((err) => {
      console.error('❌ Generation failed:', err);
      process.exit(1);
    });
}
