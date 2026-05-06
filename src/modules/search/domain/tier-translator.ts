import { InternalTier, UserScope } from '@/shared/domain';
import { FilterClause, MetadataFilter } from './metadata-filter';

// SPEC §4. The tier model is the heart of search:
//   - 6 internal tiers, mutually exclusive (a doc matches at most one)
//   - 5 user scopes, each maps to a contiguous range of internal tiers
//   - --exact reduces a scope to its strictly-shared layer only

export interface TierFilter {
  tier: InternalTier;
  filter: MetadataFilter;
}

export type DocTypeMode =
  // Regular search excludes notes. Adds `doc_type != note`.
  | 'regular'
  // Notes-only search. Adds `doc_type = note`.
  | 'notes'
  // Audit / list — no doc_type constraint (everything in tier).
  | 'any';

export interface TranslateInput {
  self: { product: string; project: string; repository: string };
  scope: UserScope;
  exact: boolean;
  // When true (the default), the walk extends past `--scope`'s base set and
  // proceeds outward through every remaining tier up to `global`, stopping at
  // the first non-empty tier. SPEC §4.4. Without this, default `--scope repo`
  // would only ever query tier 1 — useless when the repo has no tagged docs
  // and the answer lives at the project / product / global tier.
  autoBroaden: boolean;
  docTypeMode: DocTypeMode;
}

// Internal-tier walk order, narrowest → broadest. Auto-broaden iterates this
// list in order; the first non-empty tier wins.
const ALL_TIERS_IN_ORDER: InternalTier[] = [
  'repo',
  'project-shared',
  'siblings',
  'product-shared',
  'cousins',
  'global',
];

// Per-scope "base set" — the tiers walked when auto-broaden is OFF. Mirrors
// SPEC §4.2 exactly. With `--no-auto-broaden` the walk is capped at this set;
// with auto-broaden it extends past the cap to global.
const SCOPE_TO_TIERS: Record<UserScope, InternalTier[]> = {
  repo: ['repo'],
  project: ['repo', 'project-shared', 'siblings'],
  product: ['repo', 'project-shared', 'siblings', 'product-shared', 'cousins'],
  global: ['repo', 'project-shared', 'siblings', 'product-shared', 'cousins', 'global'],
  // `notes` walks the same tiers as global; the doc_type filter does the narrowing.
  notes: ['repo', 'project-shared', 'siblings', 'product-shared', 'cousins', 'global'],
};

const EXACT_TIER: Partial<Record<UserScope, InternalTier>> = {
  repo: 'repo',
  project: 'project-shared',
  product: 'product-shared',
  global: 'global',
  // `notes --exact` is undefined in SPEC; pragmatically pin to tier 1 ("just my repo's notes").
  notes: 'repo',
};

export function translate(input: TranslateInput): TierFilter[] {
  let tiers: InternalTier[];
  if (input.exact) {
    tiers = [EXACT_TIER[input.scope] as InternalTier];
  } else if (input.autoBroaden) {
    // Auto-broaden walks all six tiers; the use-case loop short-circuits on
    // the first non-empty tier. `--scope` becomes a no-op when auto-broaden is
    // on (which is the default) — by design: with early stop, the most-specific
    // hit always wins, so capping the walk would only suppress useful results.
    tiers = ALL_TIERS_IN_ORDER;
  } else {
    tiers = SCOPE_TO_TIERS[input.scope];
  }
  return tiers.map((tier) => ({ tier, filter: buildFilter(tier, input) }));
}

function buildFilter(tier: InternalTier, input: TranslateInput): MetadataFilter {
  const clauses = [...tierCoreClauses(tier, input.self)];
  const docTypeClause = docTypeFilter(input.docTypeMode);
  if (docTypeClause) clauses.push(docTypeClause);
  return { logic: 'and', clauses };
}

function tierCoreClauses(tier: InternalTier, self: TranslateInput['self']): FilterClause[] {
  switch (tier) {
    case 'repo':
      return [
        eq('scope_level', 'repo'),
        eq('product', self.product),
        eq('project', self.project),
        eq('repository', self.repository),
      ];
    case 'project-shared':
      return [eq('scope_level', 'project'), eq('product', self.product), eq('project', self.project)];
    case 'siblings':
      return [
        eq('scope_level', 'repo'),
        eq('product', self.product),
        eq('project', self.project),
        ne('repository', self.repository),
      ];
    case 'product-shared':
      return [eq('scope_level', 'product'), eq('product', self.product)];
    case 'cousins':
      // SPEC §4.5: avoid OR by using `in` to keep this a pure-AND condition.
      return [
        { key: 'scope_level', op: 'in', value: ['repo', 'project'] },
        eq('product', self.product),
        ne('project', self.project),
      ];
    case 'global':
      return [eq('scope_level', 'global')];
    default: {
      // Compile-time exhaustiveness check.
      const _exhaustive: never = tier;
      return _exhaustive;
    }
  }
}

function docTypeFilter(mode: DocTypeMode): FilterClause | null {
  if (mode === 'regular') return ne('doc_type', 'note');
  if (mode === 'notes') return eq('doc_type', 'note');
  return null;
}

function eq(key: string, value: string): FilterClause {
  return { key, op: 'eq', value };
}

function ne(key: string, value: string): FilterClause {
  return { key, op: 'ne', value };
}
