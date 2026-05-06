// Lorebook product / project / repository slug rules:
//   - lowercase ASCII letters, digits, hyphens
//   - must start with a letter, must end with letter or digit
//   - 2–40 chars total (no consecutive hyphens enforced separately)
//
// Examples that pass:  "lorebook", "sw", "sport-wrench", "otto-sport", "esw-2-0".
// Examples that fail:  "Sport", "1abc", "ab-",  "a", "ab--cd" (we additionally
// reject consecutive hyphens for readability — not a regex thing).

const SLUG_RE = /^[a-z][a-z0-9-]{0,38}[a-z0-9]$/;

export class InvalidSlugError extends Error {
  constructor(value: string, hint?: string) {
    const base = `Invalid slug: "${value}". Expected: lowercase letters/digits/hyphens, start with a letter, end with letter or digit, 2–40 chars.`;
    super(hint ? `${base} ${hint}` : base);
    this.name = 'InvalidSlugError';
  }
}

export function assertSlug(value: string, label = 'slug'): void {
  if (!SLUG_RE.test(value)) {
    throw new InvalidSlugError(value, `(${label})`);
  }
  if (value.includes('--')) {
    throw new InvalidSlugError(value, `(${label} — no consecutive hyphens)`);
  }
}

export function isValidSlug(value: string): boolean {
  return SLUG_RE.test(value) && !value.includes('--');
}
