import { translate } from './tier-translator';

const SELF = { product: 'sport-wrench', project: 'esw-2.0', repository: 'esw-api' };
const ALL_SIX = [
  'repo',
  'project-shared',
  'siblings',
  'product-shared',
  'cousins',
  'global',
];

describe('tier translator (SPEC §4)', () => {
  // Helper — pulls the tier names out of the result, in order.
  const tierNames = (input: Parameters<typeof translate>[0]) =>
    translate(input).map((t) => t.tier);

  // Auto-broaden is the default. SPEC §4.4: walk extends past the scope's base
  // set, all the way to global, until the use-case loop hits a non-empty tier.
  describe('auto-broaden ON (default) — walks all 6 tiers regardless of --scope', () => {
    it.each([['repo'], ['project'], ['product'], ['global'], ['notes']] as const)(
      '%s → all 6 tiers',
      (scope) => {
        const docTypeMode = scope === 'notes' ? 'notes' : 'regular';
        expect(
          tierNames({ self: SELF, scope, exact: false, autoBroaden: true, docTypeMode }),
        ).toEqual(ALL_SIX);
      },
    );
  });

  // --no-auto-broaden caps the walk at the scope's §4.2 base set.
  describe('--no-auto-broaden caps the walk at the scope\'s base set (SPEC §4.2)', () => {
    it('repo → just tier 1', () => {
      expect(
        tierNames({ self: SELF, scope: 'repo', exact: false, autoBroaden: false, docTypeMode: 'regular' }),
      ).toEqual(['repo']);
    });
    it('project → tiers 1+2+3', () => {
      expect(
        tierNames({ self: SELF, scope: 'project', exact: false, autoBroaden: false, docTypeMode: 'regular' }),
      ).toEqual(['repo', 'project-shared', 'siblings']);
    });
    it('product → tiers 1..5', () => {
      expect(
        tierNames({ self: SELF, scope: 'product', exact: false, autoBroaden: false, docTypeMode: 'regular' }),
      ).toEqual(['repo', 'project-shared', 'siblings', 'product-shared', 'cousins']);
    });
    it('global → all 6 tiers', () => {
      expect(
        tierNames({ self: SELF, scope: 'global', exact: false, autoBroaden: false, docTypeMode: 'regular' }),
      ).toEqual(ALL_SIX);
    });
    it('notes → all 6 tiers (doc_type filter does the narrowing)', () => {
      expect(
        tierNames({ self: SELF, scope: 'notes', exact: false, autoBroaden: false, docTypeMode: 'notes' }),
      ).toEqual(ALL_SIX);
    });
  });

  describe('--exact reduces to a single tier (overrides auto-broaden)', () => {
    it.each([
      ['repo', 'repo'],
      ['project', 'project-shared'],
      ['product', 'product-shared'],
      ['global', 'global'],
    ] as const)('%s --exact → %s', (scope, tier) => {
      expect(
        tierNames({ self: SELF, scope, exact: true, autoBroaden: true, docTypeMode: 'regular' }),
      ).toEqual([tier]);
    });
  });

  describe('per-tier filter shape (SPEC §4.1)', () => {
    const filterFor = (tier: string) =>
      translate({
        self: SELF,
        scope: 'global',
        exact: false,
        autoBroaden: true,
        docTypeMode: 'any',
      }).find((t) => t.tier === tier)!.filter;

    it('tier 1 (repo) pins all four hierarchy fields with =', () => {
      const f = filterFor('repo');
      expect(f.logic).toBe('and');
      expect(f.clauses).toEqual(
        expect.arrayContaining([
          { key: 'scope_level', op: 'eq', value: 'repo' },
          { key: 'product', op: 'eq', value: 'sport-wrench' },
          { key: 'project', op: 'eq', value: 'esw-2.0' },
          { key: 'repository', op: 'eq', value: 'esw-api' },
        ]),
      );
    });

    it('tier 3 (siblings) excludes the current repo with !=', () => {
      const f = filterFor('siblings');
      expect(f.clauses).toEqual(
        expect.arrayContaining([{ key: 'repository', op: 'ne', value: 'esw-api' }]),
      );
    });

    it('tier 5 (cousins) uses IN to keep a single AND-only condition (SPEC §4.5)', () => {
      const f = filterFor('cousins');
      expect(f.clauses).toEqual(
        expect.arrayContaining([
          { key: 'scope_level', op: 'in', value: ['repo', 'project'] },
          { key: 'project', op: 'ne', value: 'esw-2.0' },
        ]),
      );
      // Same-field AND is unsatisfiable on RAGFlow, so the translator must NOT
      // emit two scope_level=… clauses.
      const scopeLevelClauses = f.clauses.filter((c) => c.key === 'scope_level');
      expect(scopeLevelClauses.length).toBe(1);
    });

    it('tier 6 (global) requires only scope_level=global', () => {
      const f = filterFor('global');
      expect(f.clauses).toEqual([{ key: 'scope_level', op: 'eq', value: 'global' }]);
    });
  });

  describe('docTypeMode injection', () => {
    it("'regular' adds doc_type != note to every tier", () => {
      const filters = translate({ self: SELF, scope: 'global', exact: false, autoBroaden: true, docTypeMode: 'regular' });
      for (const tf of filters) {
        expect(tf.filter.clauses).toEqual(
          expect.arrayContaining([{ key: 'doc_type', op: 'ne', value: 'note' }]),
        );
      }
    });
    it("'notes' adds doc_type = note to every tier", () => {
      const filters = translate({ self: SELF, scope: 'global', exact: false, autoBroaden: true, docTypeMode: 'notes' });
      for (const tf of filters) {
        expect(tf.filter.clauses).toEqual(
          expect.arrayContaining([{ key: 'doc_type', op: 'eq', value: 'note' }]),
        );
      }
    });
    it("'any' adds no doc_type clause (audit / list)", () => {
      const filters = translate({ self: SELF, scope: 'global', exact: false, autoBroaden: true, docTypeMode: 'any' });
      for (const tf of filters) {
        expect(tf.filter.clauses.find((c) => c.key === 'doc_type')).toBeUndefined();
      }
    });
  });
});
