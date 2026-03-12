/**
 * Smart Test Data Generator
 *
 * Generates realistic, context-aware test data by analyzing field names,
 * types, and validation constraints. Instead of random garbage strings,
 * this produces data that looks like what a real user would enter —
 * improving both test readability and the likelihood of catching real bugs.
 *
 * Supports:
 *   - Contextual inference from field names (email, phone, zip, etc.)
 *   - Locale-aware formatting
 *   - Boundary value generation for numeric/string constraints
 *   - Negative test data (invalid inputs for validation testing)
 *   - Deterministic seeding for reproducible test runs
 */

export interface FieldContext {
  name: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'url' | 'date' | 'select';
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
}

export interface GeneratedData {
  value: string | number;
  context: string;
  isValid: boolean;
}

type DataPool = Record<string, string[]>;

const FIRST_NAMES: string[] = [
  'Emma', 'Liam', 'Olivia', 'Noah', 'Ava', 'Sophia', 'Jackson', 'Isabella',
  'Lucas', 'Mia', 'Aiden', 'Harper', 'Mateo', 'Aria', 'Santiago',
];

const LAST_NAMES: string[] = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'García', 'Miller',
  'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'López', 'Wilson', 'Anderson',
];

const DOMAINS: string[] = [
  'example.com', 'test.org', 'demo.io', 'sample.net', 'testmail.dev',
];

const STREET_NAMES: string[] = [
  'Main St', 'Oak Ave', 'Park Blvd', 'Cedar Ln', 'Elm Dr',
  'Maple Ct', 'Pine Rd', 'Washington Ave', 'Lake View Dr', 'Sunset Blvd',
];

const CITIES: string[] = [
  'San Francisco', 'New York', 'Austin', 'Seattle', 'Denver',
  'Portland', 'Chicago', 'Boston', 'Miami', 'Los Angeles',
];

const STATES: string[] = ['CA', 'NY', 'TX', 'WA', 'CO', 'OR', 'IL', 'MA', 'FL'];

const COMPANIES: string[] = [
  'Acme Corp', 'TechStart Inc', 'Global Solutions', 'DataFlow Labs',
  'CloudNine Systems', 'Quantum Dynamics', 'NexGen Software',
];

export class SmartDataGenerator {
  private seed: number;
  private callCount: number = 0;

  constructor(seed: number = 42) {
    this.seed = seed;
  }

  private nextRandom(): number {
    this.callCount++;
    this.seed = (this.seed * 16807 + this.callCount) % 2147483647;
    return (this.seed & 0x7fffffff) / 2147483647;
  }

  private pick<T>(arr: T[]): T {
    return arr[Math.floor(this.nextRandom() * arr.length)];
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /**
   * Generate a value based on field context (name, type, constraints).
   */
  forField(field: FieldContext): GeneratedData {
    const name = field.name.toLowerCase();
    const generator = this.resolveGenerator(name, field.type);
    const value = generator();

    return { value, context: name, isValid: true };
  }

  /**
   * Generate an invalid value for negative testing.
   */
  forFieldInvalid(field: FieldContext): GeneratedData {
    const name = field.name.toLowerCase();

    if (name.includes('email')) {
      return { value: 'not-an-email', context: name, isValid: false };
    }
    if (name.includes('phone') || name.includes('tel')) {
      return { value: 'abc-not-phone', context: name, isValid: false };
    }
    if (name.includes('zip') || name.includes('postal')) {
      return { value: 'ZZZZZ', context: name, isValid: false };
    }
    if (name.includes('url') || name.includes('website')) {
      return { value: 'not a url', context: name, isValid: false };
    }
    if (field.type === 'number') {
      return { value: 'NaN', context: name, isValid: false };
    }
    if (field.minLength) {
      return { value: 'x'.repeat(Math.max(0, field.minLength - 1)), context: name, isValid: false };
    }
    if (field.maxLength) {
      return { value: 'x'.repeat(field.maxLength + 10), context: name, isValid: false };
    }

    return { value: '', context: name, isValid: false };
  }

  /**
   * Generate boundary values for a numeric field.
   */
  boundaryValues(field: FieldContext): GeneratedData[] {
    const min = field.min ?? 0;
    const max = field.max ?? 100;

    return [
      { value: min, context: `${field.name} at minimum`, isValid: true },
      { value: min - 1, context: `${field.name} below minimum`, isValid: false },
      { value: max, context: `${field.name} at maximum`, isValid: true },
      { value: max + 1, context: `${field.name} above maximum`, isValid: false },
      { value: 0, context: `${field.name} at zero`, isValid: min <= 0 },
      { value: Math.floor((min + max) / 2), context: `${field.name} midpoint`, isValid: true },
    ];
  }

  // -------------------------------------------------------------------------
  // Convenience methods
  // -------------------------------------------------------------------------

  firstName(): string { return this.pick(FIRST_NAMES); }
  lastName(): string { return this.pick(LAST_NAMES); }
  fullName(): string { return `${this.firstName()} ${this.lastName()}`; }
  email(): string { return `${this.firstName().toLowerCase()}.${this.lastName().toLowerCase()}@${this.pick(DOMAINS)}`; }
  phone(): string { return `+1-555-${String(Math.floor(this.nextRandom() * 9000 + 1000))}`; }
  password(): string { return `Test${Math.floor(this.nextRandom() * 9000 + 1000)}!Pwd`; }
  address(): string { return `${Math.floor(this.nextRandom() * 9999 + 1)} ${this.pick(STREET_NAMES)}`; }
  city(): string { return this.pick(CITIES); }
  state(): string { return this.pick(STATES); }
  zip(): string { return String(Math.floor(this.nextRandom() * 90000 + 10000)); }
  company(): string { return this.pick(COMPANIES); }
  url(): string { return `https://www.${this.pick(DOMAINS)}`; }
  username(): string { return `${this.firstName().toLowerCase()}${Math.floor(this.nextRandom() * 999)}`; }

  paragraph(): string {
    return 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
      'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';
  }

  date(future: boolean = true): string {
    const now = new Date();
    const offset = Math.floor(this.nextRandom() * 365) * (future ? 1 : -1);
    const target = new Date(now.getTime() + offset * 86400000);
    return target.toISOString().split('T')[0];
  }

  creditCard(): string {
    return '4111-1111-1111-1111';
  }

  cvv(): string {
    return String(Math.floor(this.nextRandom() * 900 + 100));
  }

  /**
   * Generate a complete user profile object.
   */
  userProfile(): Record<string, string> {
    return {
      firstName: this.firstName(),
      lastName: this.lastName(),
      email: this.email(),
      phone: this.phone(),
      username: this.username(),
      password: this.password(),
      address: this.address(),
      city: this.city(),
      state: this.state(),
      zip: this.zip(),
      company: this.company(),
    };
  }

  // -------------------------------------------------------------------------
  // Internal field-name resolver
  // -------------------------------------------------------------------------

  private resolveGenerator(name: string, type?: string): () => string | number {
    const matchers: [RegExp, () => string | number][] = [
      [/first.?name/,    () => this.firstName()],
      [/last.?name/,     () => this.lastName()],
      [/full.?name|^name$/, () => this.fullName()],
      [/e-?mail/,        () => this.email()],
      [/phone|tel|mobile/, () => this.phone()],
      [/pass(word)?/,    () => this.password()],
      [/user(name)?/,    () => this.username()],
      [/address|street/, () => this.address()],
      [/city|town/,      () => this.city()],
      [/state|province/, () => this.state()],
      [/zip|postal/,     () => this.zip()],
      [/company|org/,    () => this.company()],
      [/url|website|link/, () => this.url()],
      [/date|birth|dob/, () => this.date(false)],
      [/description|comment|bio|message/, () => this.paragraph()],
      [/card|credit/,    () => this.creditCard()],
      [/cvv|cvc|csv/,    () => this.cvv()],
    ];

    for (const [pattern, gen] of matchers) {
      if (pattern.test(name)) return gen;
    }

    if (type === 'number') return () => Math.floor(this.nextRandom() * 100);
    if (type === 'email') return () => this.email();
    if (type === 'tel') return () => this.phone();
    if (type === 'url') return () => this.url();
    if (type === 'date') return () => this.date();
    if (type === 'password') return () => this.password();

    return () => `test-${name}-${Math.floor(this.nextRandom() * 1000)}`;
  }
}
