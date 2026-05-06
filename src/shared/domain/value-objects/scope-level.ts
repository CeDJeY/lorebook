/**
 * Document scope level. Determines which hierarchy fields are required and
 * which tier the document is matched in during search.
 *
 * See SPEC §2.3.
 */
export const SCOPE_LEVELS = ['repo', 'project', 'product', 'global'] as const;

export type ScopeLevel = (typeof SCOPE_LEVELS)[number];

export const isScopeLevel = (v: string): v is ScopeLevel =>
  (SCOPE_LEVELS as readonly string[]).includes(v);
