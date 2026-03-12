# 🧪 Playwright AI Testing

[![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white)](https://playwright.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![AI Augmented](https://img.shields.io/badge/AI-Augmented-blueviolet)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> **An experimental framework that augments Playwright E2E testing with AI capabilities** — automatic test generation, self-healing locators, visual regression with intelligent diffing, risk-based test prioritization, and context-aware test data generation.

---

## What is AI-Driven Testing?

Traditional E2E test automation is brittle: tests break when selectors change, writing them is slow, and teams waste CI minutes running irrelevant tests. **AI-driven testing** addresses each of these pain points:

| Problem | AI Solution |
|---------|-------------|
| Writing tests is slow | **AI Test Generator** crawls a page and writes complete test files |
| Selectors break constantly | **Self-Healing Locators** cascade through multiple strategies automatically |
| Visual bugs slip through | **Visual AI Comparison** detects pixel-level regressions with tolerance |
| CI runs take too long | **Test Prioritizer** analyzes git diffs and runs critical tests first |
| Test data is unrealistic | **Smart Data Generator** produces context-aware, realistic inputs |

---

## Architecture

```
playwright-ai-testing/
│
├── src/
│   ├── generators/
│   │   ├── ai-client.ts          # AI provider abstraction (Mock + OpenAI)
│   │   └── test-generator.ts     # Crawl → Analyze → Generate .spec.ts
│   │
│   ├── helpers/
│   │   ├── self-healing-locator.ts  # Resilient locator cascade
│   │   └── visual-compare.ts       # Pixel-level screenshot diffing
│   │
│   ├── prioritization/
│   │   ├── risk-mapper.ts        # File → test mapping + risk scoring
│   │   └── test-prioritizer.ts   # Git-aware execution planner
│   │
│   └── data/
│       └── smart-data-generator.ts  # Context-aware test data factory
│
├── tests/
│   ├── ai-generated.spec.ts     # Tests produced by the AI generator
│   ├── self-healing.spec.ts     # Self-healing locator demonstrations
│   ├── visual.spec.ts           # Visual regression tests
│   └── prioritized.spec.ts      # Risk-tagged test suite
│
├── .github/workflows/
│   └── ai-tests.yml             # Multi-stage CI pipeline
│
├── playwright.config.ts
├── package.json
└── tsconfig.json
```

### Data Flow

```
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│  Target URL  │────▶│  Page Crawler │────▶│  Page Analysis   │
└─────────────┘     └──────────────┘     └────────┬────────┘
                                                   │
                                                   ▼
                                          ┌────────────────┐
                                          │   AI Client     │
                                          │  (Mock/OpenAI)  │
                                          └────────┬───────┘
                                                   │
                                                   ▼
                                          ┌────────────────┐
                                          │  .spec.ts file  │
                                          │  with tests     │
                                          └────────────────┘

┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│  git diff    │────▶│ Risk Mapper   │────▶│ Prioritized Plan │
└─────────────┘     └──────────────┘     └─────────────────┘

┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│  Locator     │────▶│ testId ──▶   │────▶│                  │
│  Request     │    │ role ──▶     │    │  First match     │
│              │    │ text ──▶     │    │  returned        │
│              │    │ css ──▶      │    │                  │
└─────────────┘     └──────────────┘     └─────────────────┘
```

---

## Features

### 1. AI-Powered Test Generation

Point the generator at any URL and it produces a complete Playwright test file:

```bash
# Generate tests from a URL (uses mock AI by default)
npm run generate -- https://www.saucedemo.com

# Use real OpenAI (requires API key in .env)
AI_PROVIDER=openai npm run generate -- https://your-app.com
```

The generator:
1. Launches a headless browser and crawls the target page
2. Extracts all interactive elements (forms, buttons, links, inputs)
3. Builds a structured page analysis
4. Sends the analysis to an AI client that generates test scenarios
5. Outputs a valid `.spec.ts` file with self-healing locators and smart data

**Mock vs. Real AI**: The mock client ships with the repo and generates realistic tests without any API key. Swap to OpenAI by setting `AI_PROVIDER=openai` and providing your key.

### 2. Self-Healing Locators

Tests break when developers rename IDs or restructure HTML. The self-healing locator tries multiple strategies in priority order:

```
Priority 1: data-testid    → Most stable, set by developers
Priority 2: ARIA role+name → Semantically meaningful
Priority 3: Text content   → Visible to users
Priority 4: CSS selector   → Last resort
```

```typescript
import { selfHealingLocator } from './src/helpers/self-healing-locator';

const button = await selfHealingLocator(page, {
  testId: 'submit-btn',        // Try first
  role: 'button:Submit Order', // Fallback
  text: 'Submit Order',        // Fallback
  css: '.btn-primary',         // Last resort
});
```

Every resolution is logged. At the end of a test run, a **Locator Health Report** shows which selectors are healthy and which are relying on fallbacks — so teams can proactively fix fragile selectors.

### 3. Visual AI Comparison

Screenshot-based regression testing with pixel-level diffing powered by `pixelmatch`:

```bash
# Capture baseline screenshots
npm run visual:baseline

# Compare against baselines
npm run visual:compare
```

Features:
- Configurable mismatch threshold (default: 10%)
- Anti-aliasing detection to reduce false positives
- Diff images with red/green highlighting for mismatched pixels
- Full-page and element-level screenshots
- Markdown report generation

### 4. Intelligent Test Prioritization

Analyzes `git diff` to determine which tests are most relevant, then orders execution by risk:

```bash
npm run test:prioritized
```

Risk scoring heuristics:
- **Critical (85–100)**: auth, payment, checkout, security
- **High (60–84)**: API routes, database models, cart, orders
- **Medium (35–59)**: UI components, forms, pages
- **Low (0–34)**: utils, styles, constants

The CI pipeline uses this to run critical tests first, providing faster feedback on the highest-risk changes.

### 5. Smart Test Data Generation

Context-aware data factory that reads field names and generates realistic values:

```typescript
import { SmartDataGenerator } from './src/data/smart-data-generator';

const data = new SmartDataGenerator();
data.email();      // → "emma.smith@example.com"
data.phone();      // → "+1-555-4821"
data.password();   // → "Test7392!Pwd"
data.userProfile() // → { firstName, lastName, email, phone, ... }

// Field-aware generation
data.forField({ name: 'shipping_zip', type: 'text' });
// → { value: "90210", context: "shipping_zip", isValid: true }

// Boundary testing
data.boundaryValues({ name: 'quantity', min: 1, max: 99 });
// → [{ value: 1 }, { value: 0 }, { value: 99 }, { value: 100 }, ...]
```

---

## Quick Start

```bash
# Clone and install
git clone <repo-url>
cd playwright-ai-testing
npm install

# Install Playwright browsers
npx playwright install

# Copy environment config
cp .env.example .env

# Run all tests
npm test

# Run with UI mode
npm run test:ui

# Run specific suites
npx playwright test tests/self-healing.spec.ts
npx playwright test --grep @critical
```

---

## CI/CD Pipeline

The GitHub Actions workflow (`.github/workflows/ai-tests.yml`) implements a multi-stage pipeline:

```
Stage 1: 🎯 Prioritize    → Analyze git diff, build test plan
Stage 2: 🔴 Critical      → Run @critical and @high tests (fast feedback)
Stage 3: 🧪 Full Suite    → Run all tests across Chromium, Firefox, WebKit
Stage 4: 📸 Visual        → Baseline capture and regression comparison
Stage 5: 🤖 AI Generation → Generate tests and verify they compile
```

Artifacts (reports, screenshots, diffs) are uploaded after each stage for review.

---

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `AI_PROVIDER` | `mock` | AI provider: `mock` or `openai` |
| `OPENAI_API_KEY` | — | Required when `AI_PROVIDER=openai` |
| `BASE_URL` | `https://www.saucedemo.com` | Target application URL |
| `VISUAL_DIFF_THRESHOLD` | `0.1` | Pixel match tolerance (0–1) |

---

## Tech Stack

- **[Playwright](https://playwright.dev)** — Cross-browser E2E testing
- **[TypeScript](https://www.typescriptlang.org)** — Type-safe test infrastructure
- **[pixelmatch](https://github.com/mapbox/pixelmatch)** — Pixel-level image comparison
- **[OpenAI](https://openai.com)** — LLM-powered test generation (optional)
- **[GitHub Actions](https://github.com/features/actions)** — CI/CD pipeline

---

## License

MIT
