import type { InventoryDocument } from '../domain/ports/document-inventory.port';
import { inspect } from './audit.use-case';

const doc = (overrides: Partial<InventoryDocument> = {}): InventoryDocument => ({
  id: 'd1',
  name: 'a-doc.md',
  metaFields: {},
  ...overrides,
});

describe('audit inspect (SPEC §3.1, §4.6)', () => {
  it('flags documents with no metadata at all', () => {
    const issues = inspect(doc(), 'lorebook');
    expect(issues).toHaveLength(1);
    expect(issues[0]?.kind).toBe('no-metadata-set');
    expect(issues[0]?.docId).toBe('lorebook:d1');
  });

  it('flags missing scope_level', () => {
    const issues = inspect(doc({ metaFields: { product: 'lorebook', doc_type: 'spec' } }), 'lorebook');
    expect(issues.find((i) => i.kind === 'missing-scope-level')).toBeTruthy();
  });

  it('flags invalid scope_level value (not in the four-tier enum)', () => {
    const issues = inspect(
      doc({ metaFields: { scope_level: 'team', doc_type: 'spec', product: 'p' } }),
      'lorebook',
    );
    expect(issues.find((i) => i.kind === 'invalid-scope-level')).toBeTruthy();
  });

  it('requires doc_type on every document, regardless of scope_level', () => {
    const issues = inspect(
      doc({ metaFields: { scope_level: 'global' /* no doc_type */ } }),
      'lorebook',
    );
    expect(issues.find((i) => i.detail.includes('doc_type'))).toBeTruthy();
  });

  it('repo-scope requires product + project + repository', () => {
    const issues = inspect(
      doc({
        metaFields: {
          scope_level: 'repo',
          doc_type: 'spec',
          product: 'lorebook',
          // project + repository missing
        },
      }),
      'lorebook',
    );
    const missing = issues.filter((i) => i.kind === 'missing-required-field').map((i) => i.detail);
    expect(missing.some((d) => d.includes('meta_fields.project'))).toBe(true);
    expect(missing.some((d) => d.includes('meta_fields.repository'))).toBe(true);
  });

  it('global-scope only requires scope_level + doc_type', () => {
    const issues = inspect(
      doc({ metaFields: { scope_level: 'global', doc_type: 'spec' } }),
      'lorebook',
    );
    expect(issues).toEqual([]);
  });

  it('passes a fully-tagged repo doc with no issues', () => {
    const issues = inspect(
      doc({
        metaFields: {
          scope_level: 'repo',
          doc_type: 'spec',
          product: 'lorebook',
          project: 'lorebook',
          repository: 'lorebook-cli',
        },
      }),
      'lorebook',
    );
    expect(issues).toEqual([]);
  });
});
