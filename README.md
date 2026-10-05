# Lorebook

> A backend-agnostic, per-repo documentation memory for AI coding agents.

Lorebook gives a coding agent a **single tool surface** for semantic search across all your repositories' documentation, plus a persistent project-memory layer ("notes") that survives between sessions. Search is scoped to the current repository by default and broadens outward only when needed.

The v1 backend is [RAGFlow](https://ragflow.io); the CLI and the Claude skill are designed so the underlying store can be swapped without touching either.

**Status:** v1 feature-complete (`lore` ships 12 commands). Verified against RAGFlow **v0.25.0**. The full design lives in [SPEC.md](./SPEC.md).

## What problem does it solve?

When working with an AI coding agent across many repos, you typically face three pains:

1. **Doc fragmentation** — relevant docs live in many repos and external systems; the agent can't find them.
2. **Cross-project leakage** — the same word means different things in different products (e.g. "auth"), polluting search results.
3. **Memory loss** — every new session forgets the architectural decisions, gotchas, and conventions established in earlier ones.

Lorebook addresses all three with:

- **Strict scope tiers** — search results are tagged with the level they came from (current repo, project-shared, sibling repo, product-shared, cross-project, global).
- **A pending-notes queue** — the agent silently captures observations during a session; you batch-review them later.
- **Backend-agnostic CLI + Claude skill** — install once, use everywhere, swap the store later.

## Install

Lorebook is not published to npm yet; install it from source:

```bash
git clone https://github.com/CeDJeY/lorebook.git
cd lorebook
yarn install
yarn install:local                  # builds dist/main.js and runs `npm install -g .`, so `lore` is on your PATH
lore install-skill                  # copies the Claude Code skill to ~/.claude/skills/lorebook/
cd <your-repo>
lore init                           # interactive bootstrap of .lorebook/manifest.json
```

Requirements: Node ≥ 20.13, a reachable RAGFlow instance, and a product's [`_lorebook-config.json`](./scripts/_lorebook-config.template.json) uploaded to its dataset (see SPEC §3.3).

### Setting up a product (one-time per dataset)

Each Lorebook product maps **1:1 to a RAGFlow dataset** (SPEC §2.1). You have two paths:

**A. Let Lorebook do it for you (recommended).**

```bash
lore setup-product sport-wrench   # interactive: pick embedding model, first project, first repo, confirm
```

Creates a RAGFlow dataset named `sport-wrench`, configured with Lorebook's recommended `parser_config` (RAPTOR off, GraphRAG off, parent-child on), uploads `_lorebook-config.json` into it as the seed catalog, and prints the next steps. Embedding model defaults to `jina-embeddings-v4@Jina`; the prompt lists every model your RAGFlow tenant has configured. Slug rules: lowercase letters/digits/hyphens, 2–40 chars, must start with a letter.

After creation, you upload your docs (via the RAGFlow UI for non-note docs; via `lore notes` for notes Lorebook authors). For each non-note doc, set its `meta_fields` (`scope_level` / `product` / `project` / `repository` / `doc_type`) in the RAGFlow UI. `lore audit` lists which docs still need attention.

**B. Set it up manually in the RAGFlow UI.**

If you want full control over dataset settings or the dataset already exists:

1. Copy the template at [`scripts/_lorebook-config.template.json`](./scripts/_lorebook-config.template.json).
2. Edit the slugs (`product`, `projects`, `repositories`) for that dataset.
3. Upload it via the RAGFlow UI into the target dataset. **Filename must be exactly `_lorebook-config.json`** (case-sensitive, leading underscore).
4. Run `lore datasets` to confirm and `lore init` to bootstrap a repo against it.

Datasets without the config are silently ignored — you can keep non-Lorebook datasets in the same RAGFlow account. Two datasets claiming the same `product` slug is a misconfig and Lorebook will refuse to operate against the catalog until it's fixed.

## Configuration

Secrets live in a local `.env` (per-repo), or `~/.lorebook/.env` for global defaults:

```dotenv
LOREBOOK_API_BASE=https://your-ragflow-host
LOREBOOK_API_KEY=ragflow-xxxxx

# Optional
LOREBOOK_PRODUCTS=slug1,slug2                  # whitelist (default: all visible)
LOREBOOK_EXTRA_HEADERS=CF-Access-Client-Id=xxx,CF-Access-Client-Secret=yyy
LOREBOOK_CACHE_TTL_SECONDS=3600                # default 1h
LOREBOOK_DEFAULT_SIMILARITY=0.2
LOREBOOK_DEFAULT_PAGE_SIZE=10
```

Datasets are resolved by **product slug**, not raw IDs. The full env-resolution chain (process env → `LOREBOOK_ENV_FILE` → `./.env` → nearest ancestor `.env` up to the git root → `~/.lorebook/.env`) is in [SPEC §6](./SPEC.md#6-configuration--secrets).

Inspect the resolved config with `lore config` (secrets redacted).

## Commands

```text
lore status                                       # connectivity + active manifest + pending notes
lore config                                       # print effective config (creds redacted)
lore datasets [refresh] [--all]                   # list Lorebook products; --all to also see non-Lorebook datasets
lore init [--product P --project J --repo R]      # bootstrap repo manifest (interactive or scripted)
lore setup-product <slug>                         # create a new Lorebook product, or report on an existing slug
lore audit                                        # check docs for missing required `meta_fields`

lore search "<query>" [--scope X] [--exact]       # tier-walked semantic search
                       [--no-auto-broaden]
                       [--limit N] [--similarity 0.2] [--json]
lore list [--scope X] [--limit N]                 # list documents in scope (no query)
lore fetch <doc_id> [--out <path>]                # download a document by <product-slug>:<doc_id>

lore notes draft [--type T] [--title T] [--body @-] [--silent]
lore notes pending [--count|--list]
lore notes review                                 # interactive: keep / edit / drop / show / quit
lore notes search "<query>" [--type T] [--include-superseded]
lore notes get <doc_id>
lore notes supersede <old> --by <new>             # mark a note as superseded
lore notes delete <doc_id>

lore install-skill [--target <path>]              # copies skill/ to ~/.claude/skills/lorebook/
```

All commands accept `--json`; the Claude skill always passes it. See [skill/REFERENCE.md](./skill/REFERENCE.md) for full flag tables.

### Notable v1 limitation

`lore notes update` is intentionally **not implemented** — RAGFlow v0.25.0 has no in-place document content-update endpoint. For content edits, draft a new note and use `lore notes supersede`, which preserves history via the `note_status` / `superseded_by` per-doc `meta_fields`.

**There is no dataset-level "metadata schema"** in RAGFlow — what looks like one (`parser_config.metadata`) is an LLM auto-generation prompt list, not a validator. Lorebook tier filters query per-doc `meta_fields`, which Lorebook sets programmatically when its own commands upload (notes), but the user has to set per-doc in the RAGFlow UI for any docs they upload outside Lorebook. `lore audit` lists which docs need attention. See [SPEC §3.4](./SPEC.md#34-how-meta_fields-get-set-and-why-theres-no-schema-verifier) for the live-verified findings and rationale.

## How search works

The tier model is the heart of Lorebook. Every document is tagged with one `scope_level` (`repo`/`project`/`product`/`global`) and the hierarchy fields (`product`, `project`, `repository`). At search time Lorebook walks an ordered list of mutually-exclusive tiers:

| # | Tier | What it adds |
|---|---|---|
| 1 | `repo`           | The current repo only |
| 2 | `project-shared` | Docs shared across all repos in your project |
| 3 | `siblings`       | Other repos in the same project |
| 4 | `product-shared` | Docs shared across all projects in the product |
| 5 | `cousins`        | Other projects in the same product |
| 6 | `global`         | Cross-product / universal |

`--scope` picks the starting tier; auto-broaden walks outward until results appear. `--exact` restricts to the strictly-shared layer. Each result carries a `tier` annotation so the agent can cite *"from project-shared docs"* vs *"from a sibling repo's runbook"*.

Full details: [SPEC §4](./SPEC.md#4-the-tier-model).

## Notes flow

The agent captures decisions, gotchas, and conventions silently during a session — they land as markdown files in `.lorebook/notes/pending/`. You batch-review them with `lore notes review`:

```
$ lore notes review

You have 2 pending note(s).

[1/2] decision · project · "ESW API: JWT over session-cookies"
  Saved 2026-04-29T10:15:32.000Z, file note__2026-04-29__decision__esw-api-jwt.md
? Action  ❯ keep — upload to RAGFlow
            edit — open in $EDITOR
            drop — delete pending file
            show — print full body
            quit — leave remaining drafts in place
```

Triggers and anti-noise rules for the agent are in [skill/SKILL.md](./skill/SKILL.md). Full flow in [SPEC §9](./SPEC.md#9-notes-flow).

## Development

```bash
yarn install                       # one-time
yarn build                         # produces a single dist/main.js
node dist/main.js --version        # → 0.1.0
yarn lint                          # eslint --fix
yarn check:isolation               # cross-module / RAGFlow / process.env boundary checks
yarn test                          # jest, 9 suites / 93 tests covering the load-bearing pure logic
yarn install:local                 # builds + `npm install -g .`, so `lore` is on your PATH
yarn uninstall:local               # removes the global install
```

`yarn install:local` is the fastest way to test changes end-to-end against your real RAGFlow — it rebuilds `dist/main.js` and globally installs the package from the local checkout, so iteration is `edit → yarn install:local → lore <command>`.

Stack: Node ≥ 20.13, **Yarn**, **NestJS** + **`nest-commander`**, **Webpack** (single-file bundle), **ESLint** + **Prettier**, **Jest** for the pure domain and adapter logic.

### Architecture

Modular monolith, Clean / Hexagonal layers per module, strict boundary enforcement:

```
src/
├── shared/
│   ├── domain/            # plain primitives (DocId, ScopeLevel, Tier, errors)
│   ├── contracts/         # cross-module ports (EventPublisher, ManifestReader, ProductCatalogReader)
│   └── infrastructure/    # config, in-memory event publisher, RAGFlow client + adapters
├── modules/               # one folder per bounded context
│   ├── manifest/          # .lorebook/manifest.json + lore init
│   ├── dataset-setup/     # lore datasets, lore setup-product
│   ├── search/            # tier translator + lore search / list / fetch
│   ├── audit/             # metadata drift detection
│   ├── notes/             # drafts, pending queue, review/upload, supersede/delete
│   └── skill-install/     # lore install-skill
└── cli/                   # NestJS bootstrap + nest-commander entry
```

**The hard rules:** cross-module imports go through `@/modules/<name>` barrels only; the RAGFlow client is reachable only from `shared/infrastructure/ragflow/`; no `process.env.*` outside the config layer (with a stdlib carve-out for `EDITOR`/`VISUAL`). `yarn check:isolation` enforces all three.

The full layout, layer responsibilities, and architectural decisions are in [CLAUDE.md](./CLAUDE.md) and [SPEC §11](./SPEC.md#11-architecture--project-layout).

## Why "Lorebook"?

Wikis are RPG-flavored; lore is the accumulated knowledge a party returns to between adventures. The metaphor matches: docs across projects, decisions across sessions, all in one searchable place.

## License

MIT © 2026 CeDJeY
