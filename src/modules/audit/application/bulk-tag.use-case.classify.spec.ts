import { classifyUntaggedReason } from './bulk-tag.use-case';

// Pure-logic regression for the "what reason should we flag this doc with"
// decision. The `missing-doc-type-only` reason is what unlocks the alternate
// action menu in `lore tag` for batch-tagged docs that just need doc_type.

describe('classifyUntaggedReason', () => {
  it('empty meta → no-meta', () => {
    expect(classifyUntaggedReason({})).toBe('no-meta');
  });

  it('any meta but no scope_level → missing-scope-level', () => {
    expect(classifyUntaggedReason({ product: 'sw' })).toBe('missing-scope-level');
    expect(classifyUntaggedReason({ scope_level: '' })).toBe('missing-scope-level');
  });

  it('garbage scope_level → invalid-scope-level', () => {
    expect(classifyUntaggedReason({ scope_level: 'team' })).toBe('invalid-scope-level');
  });

  it('hierarchy field missing for the chosen scope → missing-required-field', () => {
    // scope_level=project requires product+project; product is missing.
    expect(
      classifyUntaggedReason({ scope_level: 'project', project: 'esw', doc_type: 'guide' }),
    ).toBe('missing-required-field');
    // scope_level=repo requires product+project+repository; repository is missing.
    expect(
      classifyUntaggedReason({
        scope_level: 'repo',
        product: 'sw',
        project: 'esw',
        doc_type: 'guide',
      }),
    ).toBe('missing-required-field');
  });

  it('hierarchy complete + only doc_type missing → missing-doc-type-only (the new branch)', () => {
    expect(
      classifyUntaggedReason({ scope_level: 'project', product: 'sw', project: 'esw' }),
    ).toBe('missing-doc-type-only');
    expect(
      classifyUntaggedReason({
        scope_level: 'repo',
        product: 'sw',
        project: 'esw',
        repository: 'esw-api',
      }),
    ).toBe('missing-doc-type-only');
    // scope=global has no hierarchy fields, so doc_type is the only thing left.
    expect(classifyUntaggedReason({ scope_level: 'global' })).toBe('missing-doc-type-only');
    // Custom fields present alongside (e.g. a batched `domain_area`) don't change the verdict.
    expect(
      classifyUntaggedReason({
        scope_level: 'product',
        product: 'sw',
        domain_area: 'auth',
      }),
    ).toBe('missing-doc-type-only');
  });

  it('fully tagged → null (not flagged)', () => {
    expect(
      classifyUntaggedReason({
        scope_level: 'project',
        product: 'sw',
        project: 'esw',
        doc_type: 'guide',
      }),
    ).toBeNull();
  });

  it('hierarchy missing AND doc_type missing → missing-required-field (precedence)', () => {
    // Don't downgrade to `missing-doc-type-only` just because doc_type is also
    // missing — the hierarchy gap is the bigger problem and the menu must reflect that.
    expect(classifyUntaggedReason({ scope_level: 'project', project: 'esw' })).toBe(
      'missing-required-field',
    );
  });
});
