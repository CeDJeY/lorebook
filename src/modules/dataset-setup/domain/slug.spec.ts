import { InvalidSlugError, assertSlug, isValidSlug } from './slug';

describe('slug validator', () => {
  describe('accepts', () => {
    it.each([
      'ab',
      'lorebook',
      'sport-wrench',
      'otto-sport',
      'esw-2-0',
      'a1',
      'sw-home',
      'a' + 'b'.repeat(38) + 'c', // 40 chars
    ])('%s', (slug) => {
      expect(isValidSlug(slug)).toBe(true);
      expect(() => assertSlug(slug)).not.toThrow();
    });
  });

  describe('rejects', () => {
    it.each([
      ['', 'empty'],
      ['a', 'too short (1 char)'],
      ['Sport', 'uppercase'],
      ['1abc', 'starts with digit'],
      ['-abc', 'starts with hyphen'],
      ['ab-', 'ends with hyphen'],
      ['ab--cd', 'consecutive hyphens'],
      ['ab cd', 'space'],
      ['ab_cd', 'underscore'],
      ['ab.cd', 'dot'],
      ['ab/cd', 'slash'],
      ['a' + 'b'.repeat(40), 'too long (>40)'],
    ])('%s (%s)', (slug) => {
      expect(isValidSlug(slug)).toBe(false);
      expect(() => assertSlug(slug)).toThrow(InvalidSlugError);
    });
  });

  it('error message includes the invalid value and label', () => {
    try {
      assertSlug('Sport', 'product');
      throw new Error('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidSlugError);
      expect((err as Error).message).toContain('Sport');
      expect((err as Error).message).toContain('product');
    }
  });

  it('flags consecutive hyphens distinctly', () => {
    try {
      assertSlug('ab--cd', 'project');
      throw new Error('should have thrown');
    } catch (err) {
      expect((err as Error).message).toContain('consecutive hyphens');
    }
  });
});
