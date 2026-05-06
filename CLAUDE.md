# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

---

## Project-Specific Guidelines

### What this project is

**Lorebook** is a backend-agnostic CLI + Claude skill for cross-repository documentation retrieval and persistent project memory. Backend in v1 is RAGFlow, but the codebase must remain swappable.

The full design is locked in [SPEC.md](./SPEC.md). **Read it before making any non-trivial change.** It defines the metadata schema, scope-tier model, manifest structure, CLI surface, and notes flow. Implementation must conform to the spec; if a spec change is needed, propose it explicitly and update SPEC.md before touching code.

### The reference architecture skill

This repo has the **`tech-leads-club-agent-skills-nestjs-modular-monolith`** skill installed under [.claude/skills/](./.claude/skills/). It is the source of truth for the modular-monolith / Clean Architecture style used here. Re-read it whenever you're about to:
- Add a new module
- Move code between layers
- Set up cross-module communication
- Decide whether a module needs CQRS

The skill's `references/` directory contains six topic deep-dives. The most relevant for this project:
- `architecture-patterns.md` — Clean Architecture layers, simple-service vs CQRS
- `state-isolation.md` — module boundaries, anti-pattern detection
- `module-communication.md` — `EventPublisher` port pattern (in-memory by default)
- `stack-configuration.md` — bootstrap, exception filter, DTOs

## Current state (Day 1 of milestones complete)

**Verified working:**
- `yarn build` produces `dist/main.js` (single executable bundle with `#!/usr/bin/env node`).
- `node dist/main.js --version` and `node dist/main.js version` both print the version cleanly (exit 0).
- `node dist/main.js --help` prints help (exit 0).
- `yarn check:isolation` passes (no boundary violations).

**Scaffolded:**
- `src/shared/{domain,contracts,infrastructure}` — primitives, event-publisher port, in-memory event-publisher, config stub, RAGFlow client stub.
- `src/cli/` — bootstrap (`main.ts`, `app.module.ts`, `version.command.ts`).
- `src/modules/{manifest,search,notes,audit,dataset-setup,skill-install}/` — empty NestJS module stubs with barrel exports.
- `skill/SKILL.md`, `skill/REFERENCE.md` — stubs (full content lands Day 7); they exist today so `npm publish` does not fail on the `files` whitelist.
- `.env.example` — documents every variable Lorebook reads.
- `./.env` — seeded with the verified bearer + CF Access creds from the design phase. Only `LOREBOOK_API_BASE` is a placeholder; update it as the first step of Day 2 (see "Known unknowns" below).

**Not yet implemented (next milestones — see SPEC §12):**
- Day 2: `RagflowClient` typed methods + **immediate smoke test** (the client and a first command that hits a real endpoint must land together; do not let the only RAGFlow-aware code go unverified for two days).
- Day 3: Config module (env resolution), datasets cache, `lore status` / `lore config` / `lore datasets`.
- Day 4: `lore init` interactive bootstrap, `lore setup-dataset`.
- Day 5: tier translator + `lore search` / `lore list` / `lore fetch` / `lore audit`.
- Day 6: notes module (draft, pending, review, search, get, update, supersede, delete).
- Day 7: `skill/SKILL.md` (full body) + `lore install-skill`, end-to-end test.
- Day 8: README polish + `npm publish`.

## Resolved facts about the RAGFlow REST API

Verified live against the user's RAGFlow on 2026-04-28 (see SPEC §0 for version + base URL). **Load-bearing — the client and tier translator depend on them.**

- **Target instance**: RAGFlow **v0.25.0** at `https://rf.example.com`, behind Cloudflare Access. Bearer + CF Access service-token headers (seeded in `./.env`) verified.
- **`metadata_condition` is accepted on `POST /api/v1/retrieval`** (not just on document listing). Pre-filtering chunks by metadata before vector search works.
- **Per-condition field name is `comparison_operator`, NOT `op`.** The public docs at <https://ragflow.io/docs/dev/http_api_reference> are wrong on this. Sending `op` returns `code=100 KeyError('comparison_operator')`. SPEC §4.6 has the correct shape.
- **No nested AND/OR groups.** A single top-level `logic: "and"|"or"` over a flat conditions list. Top-level `OR` *does* work (verified). You cannot combine tier filters into one call because tier filters need nested AND-of-ORs. Each tier is its own retrieval call.
- **Operators (verified strings):** `=`, `!=`, `in`, `not in`, `contains`, `not contains`, `empty`, `not empty`. The long form `"is empty"` does NOT work.
- **Silent-failure footgun**: unknown operator strings (`eq`, `==`, `like`, `is empty`, typos) return `code=0` with **zero results** — no error. The client MUST whitelist operators before sending or all bugs in this layer will be invisible.
- **Missing-key trap.** If a metadata key is unset on a document, *no* `metadata_condition` referencing that key matches it — including `empty`/`not empty`. So `lore audit` cannot find missing-key docs server-side; it must list and inspect client-side.
- **Same-field AND is unsatisfiable**: `{X=A AND X=B}` returns 0 (a chunk has one value per key). Tier 5 (`cousins`) uses `IN [repo,project]` to union scope_levels in a single condition.
- **GET vs POST serialization**: `POST /retrieval` takes `metadata_condition` as a real JSON object in the body. `GET /datasets/{id}/documents` takes it as a JSON-string in the query — different serialization paths in the client.

## Test discipline

Two complementary test layers in v1 — neither is comprehensive, both are load-bearing for what they cover:

1. **Primitive jest suite** (`yarn test`) covering the highest-leverage pure logic: tier translator, RAGFlow operator whitelist, filter compiler, note serializer, audit field-rules, `DocId` parsing. Co-located `*.spec.ts` next to source. **When you change any of these files, update the spec.** Don't grow the suite into broad coverage in v1 — the goal is to lock the load-bearing semantics, not to chase percentages.
2. **Live smoke test against the real RAGFlow.** Every change to `src/shared/infrastructure/ragflow/` must be exercised against the live instance before merge. The harness is `lore datasets`. Day 2 shipped the client + `lore datasets` together for exactly this reason — never let RAGFlow-aware code exist without a command that exercises it.

## Commands

Package manager: **Yarn**. Node version pinned in `.nvmrc` (≥ 20.13).

- `yarn build` — `nest build` (Webpack builder, emits a single bundled `dist/main.js`).
- `yarn start` — run the built CLI: `node dist/main.js`.
- `yarn lint` — ESLint over `src/`, with `--fix`.
- `yarn format` — Prettier over `src/`.
- `yarn test` — Jest, `--runInBand`. Specs co-located as `**/*.spec.ts` under `src/`. v1 ships ~6 spec files covering the highest-leverage pure logic; broader coverage is deferred (see SPEC §13).
- `yarn check:isolation` — boundary checks (`scripts/validate-isolation.sh`).
- Publish: `yarn build && npm publish` — `prepublishOnly` enforces the build.

TypeScript path aliases (configured in `tsconfig.json`, resolved by `webpack.config.js`):
```
@/shared/domain
@/shared/contracts
@/shared/infrastructure
@/modules/manifest
@/modules/search
@/modules/notes
@/modules/audit
@/modules/dataset-setup
@/modules/skill-install
@/*    (internal module-private paths)
```

## Architecture

**Modular monolith** following the installed reference skill. NestJS standalone application context plus `nest-commander` for CLI entry points. Single bundled `dist/main.js` via Webpack.

### Layer split (per feature module under `src/modules/<feature>/`)

```
domain/         # Plain TS classes — entities, value objects, ports (interfaces),
                # exceptions. Zero framework imports.
application/    # Services with business logic, use cases, DTOs, event handlers.
infrastructure/ # Adapters: RAGFlow-backed implementations of domain ports, mappers,
                # filesystem stores. Imports from shared/infrastructure as needed.
presentation/   # nest-commander @Command classes, presenters (Domain → human / JSON).
<feature>.module.ts   # NestJS module wiring providers and exports.
index.ts        # Barrel — the ONLY surface other modules may import.
```

### Architectural rules (do not violate)

1. **Boundaries via barrels.** Cross-module imports go through `@/modules/<name>` only. Direct paths into another module's `domain/`, `application/`, etc. are forbidden — `validate-isolation.sh` enforces this.
2. **Backend isolation.** All RAGFlow-aware code lives in `src/shared/infrastructure/ragflow/`. Domain, application, and presentation layers consume backend-agnostic ports defined in their own `domain/` and never import from `shared/infrastructure/ragflow/`. Swapping backends means rewriting only that one folder.
3. **Plain domain classes.** Entities and value objects are plain TypeScript classes with `public readonly` fields. **Do not introduce `Entity<Props>` or `ValueObject<T>` base classes** — the reference skill's examples never use them and we deliberately removed them after Day 1.
4. **Tier model is locked.** The six internal tiers (`repo` / `project-shared` / `siblings` / `product-shared` / `cousins` / `global`) and the four user-facing scopes (`repo` / `project` / `product` / `global`, plus `notes`) are defined in SPEC §4. Any change to tier semantics requires a SPEC update first.
5. **Manual metadata only in v1.** No LLM-driven metadata extraction. No `lore index` command. Front-matter parsing exists only for notes (which Lorebook itself authors). Document ingestion is done manually via the RAGFlow UI.
6. **Single source of truth for vocabularies.** Allowed values for `project`, `repository`, etc. live in `_lorebook-config.json` *inside* each product's RAGFlow dataset. Never hardcode vocab in source.
7. **`domain_area` does not exist in v1.** It's deferred to v0.2; do not add it to schemas, prompts, or filters.
8. **Cross-module communication via the `EventPublisher` port.** Defined in `@/shared/contracts`. Default implementation is in-memory (no-op fan-out for v1 since nothing subscribes yet). Never inject another module's services directly.
9. **Symbol DI tokens.** Ports export both the interface and a `Symbol` for `@Inject()`. Implementations bind in the module's `<feature>.module.ts` via `{ provide: TOKEN, useClass: Adapter }`.
10. **Simple service pattern by default.** No CQRS unless a module's read/write paths genuinely diverge. Lorebook v1 has no module that needs CQRS.
11. **Domain-specific exceptions.** Each module defines its own error classes extending `DomainError` (from `@/shared/domain`). Presenters map them to user-visible messages.
12. **No shared mutable state.** No top-level `export const x = new ...`. All instances live in DI.

### Recurring patterns (rediscovered the hard way during Days 5–6)

These are not architectural rules but consistent patterns that solve recurring problems. Skipping them produces the same class of failure each time.

- **Adapter → module imports must be `import type`.** RAGFlow adapters live in `src/shared/infrastructure/ragflow/adapters/` and reference module-owned port interfaces (e.g. `DatasetRepository` from `@/modules/dataset-setup`). Use `import type { ... }` for these — TS erases them at compile time. Runtime imports create a cycle: `module.ts` → `@/shared/infrastructure` barrel → `ragflow.module.ts` → adapter → module barrel → reload `module.ts` (still mid-construction → `undefined`). When you see `Nest cannot create the X module instance. The module at index [N] of the imports array is undefined`, this is the cause.
- **Adapters return POJOs, not class instances.** Where a port returns `Dataset[]` (a class), the adapter returns plain objects matching the structural shape. This avoids importing the runtime class and reinforces the cycle-break above. Use cases or presenters wrap into class instances if class identity matters; v1 callers don't need it.
- **For one module to read another's data, define a port in `@/shared/contracts`.** Examples: `EventPublisher`, `ManifestReader`, `ProductCatalogReader`. The module owning the data binds the port to its concrete adapter. Other modules `@Inject` the port symbol. This keeps direction one-way through shared/contracts and avoids the rule-8 prohibition on cross-module service injection.
- **One sanctioned exception** to the no-cross-module-injection rule: `notes` imports `SearchModule` directly to reuse `SearchUseCase`/`FetchUseCase` for `lore notes search`/`lore notes get`. Strictly read-only, one-way. Documented in `notes.module.ts`. If a second case appears, formalize as a shared/contracts port instead.
- **`@Global()` on the module that owns a shared port.** `ManifestModule` is `@Global()` so feature modules don't need to import it explicitly to inject `MANIFEST_READER`. Same pattern works for any future shared-port owner.
- **Each consuming module binds locally for shared/contracts ports.** `PRODUCT_CATALOG_READER` and `SEARCH_SERVICE` are bound with `useExisting:` in every module that injects them — search, audit, notes. Annoying boilerplate, but explicit and avoids token-resolution surprises.

### Architectural decisions made (2026-04-27)

These reflect choices that were considered and resolved during Day 1 design. They are **not** open for re-litigation without explicit user direction:

| Decision | Resolution | Why |
|---|---|---|
| NX monorepo? | **No.** Single-package layout with path aliases. | Significant setup tax for one CLI binary. Reconsider if a second app appears. |
| Biome instead of ESLint+Prettier? | **No, keep ESLint+Prettier.** | User preference, mirrors the team's reference project. Skill prefers Biome but it's not a hard rule. |
| `Entity<Props>` / `ValueObject<T>` base classes? | **Dropped.** Plain classes throughout. | Skill's examples never use them; reference project's heavyweight pattern was unjustified. |
| CQRS? | **No, simple-service pattern.** | No module has divergent read/write needs. Skill itself recommends simple services as default. |
| Real cross-module event publisher? | **In-memory only for v1.** Port is in place. | No subscribers yet. Real fan-out lands when a module first needs to react to another's events. |
| Module-prefixed entity names (`SearchDocument`, etc.)? | **No.** Plain names within their module. | Skill's prefix rule is for shared-database collisions; we don't have a shared DB. Import path disambiguates. |
| Husky / git hooks? | **No.** | User preference. Run `yarn lint && yarn check:isolation` manually. |
| npm name `lorebook` vs `@cedjey/lorebook`? | **`@cedjey/lorebook` (scoped).** | Both are available; scoped keeps the namespace tidy and ducks bikeshedding. Locked on Day 1, do not re-litigate on Day 8. |

## Conventions

- All commands accept `--json` for machine output. The skill always passes `--json`.
- Commands that mutate state ask for confirmation unless `--yes` is passed.
- Secrets are loaded **only** via `LorebookConfigService` (`@/shared/infrastructure`). Never call `process.env.*` outside `src/cli/main.ts` or the config layer (enforced by `validate-isolation.sh`).
- Error messages are actionable: explain what failed *and* what to try next.
- Prefer named exports. One command per file under `<module>/presentation/commands/`.
- Mappers must be pure. Don't perform I/O or have hidden state.
- DTOs use `class-validator`; nest-commander handles option parsing, then DTOs validate.
- Each module's `index.ts` exports **only** the public surface (typically just `<Feature>Module`). No leaking entities, services, or constants unless another module needs them — and if it does, that's a design smell to discuss first.

## Code style

- TypeScript strict, decorators, ES2021, CommonJS module output (Webpack bundles to a single file).
- Strict flags enabled: `strictNullChecks`, `noImplicitAny`, `strictFunctionTypes`, `noImplicitReturns`, `noImplicitOverride`, `noUncheckedIndexedAccess`.
- `zod` for runtime validation of external inputs that aren't Nest DTOs (manifest JSON, RAGFlow responses, frontmatter).
- ESLint flat config (`eslint.config.js`); fix all warnings, don't suppress without a code comment justifying it.
- Prettier (`single quote`, `trailing comma all`, `print width 110`).

## Skill content

The shipped `skill/SKILL.md` is part of the user-facing contract (when written, in Day 7). Edits to it should be deliberate and reviewed alongside code changes that affect agent behavior. Anti-noise rules (SPEC §10.3) must be preserved.

## When to update SPEC.md

Update SPEC.md whenever a change affects:

- The metadata schema or tier model
- The CLI command surface or flag semantics
- The manifest schema (`.lorebook/manifest.json`)
- The notes flow (capture, pending, review, lifecycle)
- The configuration / secrets resolution chain
- The skill's published behavior

Do not update SPEC.md for purely internal refactors that preserve all of the above.

## Tooling notes

- Build is via `nest build` with the Webpack builder (`nest-cli.json` → `compilerOptions.builder: "webpack"`). Output is a single bundled `dist/main.js`.
- ESLint flat config (`eslint.config.js`) extends airbnb-base + airbnb-typescript/base + typescript-eslint recommended (incl. type-checked) + jest recommended + prettier last. Type-aware rules require valid `tsconfig.json` / `tsconfig.spec.json`.
- No Husky / git hooks. Run `yarn lint && yarn check:isolation` manually.
- Publish: `npm publish` runs `prepublishOnly` (= `yarn build`). The `files` whitelist in `package.json` ensures only `dist/`, `skill/`, `README.md`, `SPEC.md`, and `LICENSE` are shipped.
- A fresh Claude Code session in this directory should: read this `CLAUDE.md`, then `SPEC.md`, then optionally `.claude/skills/tech-leads-club-agent-skills-nestjs-modular-monolith/SKILL.md` if architectural work is on the agenda.
