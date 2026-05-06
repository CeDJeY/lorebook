/**
 * All `LOREBOOK_*` environment variable names. Centralized so we never
 * sprinkle string literals across the codebase and so adding a new
 * variable lands in one place.
 *
 * See SPEC §6 for the full resolution chain and the meaning of each.
 */
export const ENV_KEYS = {
  API_BASE: 'LOREBOOK_API_BASE',
  API_KEY: 'LOREBOOK_API_KEY',
  PRODUCTS: 'LOREBOOK_PRODUCTS',
  EXTRA_HEADERS: 'LOREBOOK_EXTRA_HEADERS',
  CACHE_TTL_SECONDS: 'LOREBOOK_CACHE_TTL_SECONDS',
  DEFAULT_SIMILARITY: 'LOREBOOK_DEFAULT_SIMILARITY',
  DEFAULT_PAGE_SIZE: 'LOREBOOK_DEFAULT_PAGE_SIZE',
  ENV_FILE: 'LOREBOOK_ENV_FILE',
} as const;

export type EnvKey = (typeof ENV_KEYS)[keyof typeof ENV_KEYS];
