/**
 * Internal search tiers — mutually exclusive partitions of the document
 * space. Auto-broaden walks them in declared order.
 *
 * See SPEC §4.1.
 */
export const INTERNAL_TIERS = [
  'repo',
  'project-shared',
  'siblings',
  'product-shared',
  'cousins',
  'global',
] as const;

export type InternalTier = (typeof INTERNAL_TIERS)[number];

/**
 * User-facing scopes. Each maps to one or more internal tiers.
 *
 * See SPEC §4.2.
 */
export const USER_SCOPES = ['repo', 'project', 'product', 'global', 'notes'] as const;

export type UserScope = (typeof USER_SCOPES)[number];
