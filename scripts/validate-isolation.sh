#!/usr/bin/env bash
#
# Lorebook state-isolation check.
#
# Verifies that:
#   1. No module imports from another module's deep path — only the
#      barrel `@/modules/<name>` is allowed.
#   2. No module imports from `@/shared/infrastructure/ragflow/` — only
#      the RAGFlow adapters inside `shared/infrastructure/ragflow/`
#      may use the client directly.
#   3. No file at module level uses `process.env.*` — env access must go
#      through `LorebookConfigService`.
#
# Run via `yarn check:isolation` or as part of CI.
#
# Adapted from .claude/skills/tech-leads-club-agent-skills-nestjs-modular-monolith/scripts/validate-isolation.sh

set -e

cd "$(dirname "$0")/.."

ERRORS=0

echo "🔍 Lorebook state-isolation check"

# ---------------------------------------------------------------------------
# 1. Cross-module imports must go through the barrel.
#    Disallow: `from '@/modules/<name>/<anything>'`
#    Allow:    `from '@/modules/<name>'`
# ---------------------------------------------------------------------------
DEEP_MODULE_IMPORTS=$(
  grep -rnE "from '@/modules/[a-z][a-z0-9-]*/" src/ 2>/dev/null \
    | grep -v ".spec." || true
)
if [ -n "$DEEP_MODULE_IMPORTS" ]; then
  echo "❌ Direct (deep) cross-module imports detected. Use the module barrel:"
  echo "$DEEP_MODULE_IMPORTS"
  ERRORS=$((ERRORS + 1))
fi

# ---------------------------------------------------------------------------
# 2. Only ragflow adapters may import the RAGFlow client.
# ---------------------------------------------------------------------------
RAGFLOW_LEAKS=$(
  grep -rnE "from ['\"]@/shared/infrastructure/ragflow" src/ 2>/dev/null \
    | grep -v "src/shared/infrastructure/ragflow/" \
    | grep -v ".spec." || true
)
if [ -n "$RAGFLOW_LEAKS" ]; then
  echo "❌ RAGFlow client imported outside src/shared/infrastructure/ragflow/:"
  echo "$RAGFLOW_LEAKS"
  echo "   Fix: introduce a port in the consuming module's domain layer and"
  echo "        implement an adapter under shared/infrastructure/ragflow/."
  ERRORS=$((ERRORS + 1))
fi

# ---------------------------------------------------------------------------
# 3. Env access must go through LorebookConfigService.
#    Allowlist:
#      - cli/main.ts (one-line VERSION fallback only)
#      - cli/version.command.ts (same fallback)
#      - cli/status.command.ts is fine — it doesn't read env.
#    Stdlib-convention env vars are allowed regardless of file:
#      EDITOR / VISUAL — shell-standard editor selection.
#      NO_COLOR (no-color.org) / FORCE_COLOR — universal terminal-color
#        conventions; reading them is how every CLI tool decides about ANSI.
#    None of these are Lorebook config, so routing them through
#    LorebookConfigService would be ceremony with no value.
# ---------------------------------------------------------------------------
DIRECT_ENV=$(
  grep -rnE "process\.env\." src/ 2>/dev/null \
    | grep -v "src/cli/main.ts" \
    | grep -v "src/cli/version.command.ts" \
    | grep -v "src/shared/infrastructure/config/" \
    | grep -v "process\.env\.\(EDITOR\|VISUAL\|NO_COLOR\|FORCE_COLOR\)" \
    | grep -v ".spec." || true
)
if [ -n "$DIRECT_ENV" ]; then
  echo "❌ Direct process.env access outside config layer:"
  echo "$DIRECT_ENV"
  echo "   Fix: read via LorebookConfigService."
  ERRORS=$((ERRORS + 1))
fi

if [ $ERRORS -gt 0 ]; then
  echo "❌ Isolation check failed with $ERRORS violation(s)."
  exit 1
fi

echo "✅ Isolation check passed."
