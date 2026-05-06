# Lorebook CLI reference

Full command surface as of v1. Source of truth for tier semantics, metadata
schema, and notes flow is `SPEC.md`.

## Setup & inspection

| Command | Purpose | Spec |
|---|---|---|
| `lore init [--product P --project J --repository R] [--yes]` | Bootstrap `.lorebook/manifest.json`. Interactive by default; passing all three slug flags skips prompts (CI/scripted use). | §5.1 |
| `lore status [--json]` | Connectivity + active manifest + pending-notes count. | §11 |
| `lore config [--json]` | Print effective resolved config (creds redacted, plus the env files loaded in load order). | §6 |
| `lore datasets [refresh] [--all] [--json]` | List **Lorebook products** (datasets that contain `_lorebook-config.json`). `refresh` / `--refresh` busts the local cache. `--all` includes non-Lorebook datasets (for debugging "I uploaded the config but it doesn't appear"). | §6.3 |
| `lore setup-product <slug>` | Create a new Lorebook product, or report on an existing one. **New slug** → prompts for embedding model + first project + first repository, asks for confirmation, creates the RAGFlow dataset, uploads the seed `_lorebook-config.json`, and prints next-steps. **Existing slug** → reports the existing product and points at `lore audit`. Lorebook does NOT try to set a "metadata schema" — RAGFlow has none; per-doc `meta_fields` is what matters (set automatically for notes; manually in the UI for other docs). Slug rules: lowercase letters/digits/hyphens, 2–40 chars. | §3.3, §3.4 |
| `lore audit [--json]` | Inspect documents in the user product's dataset for missing required `meta_fields`. Per-doc meta_fields are what tier filters query against. Exit 1 if any issues. | §3.1, §4.6 |
| `lore tag` | Interactive companion to `lore audit`. Walks every untagged doc one at a time; for each you accept an LLM suggestion, customize, skip, re-classify, or quit. Reuses the LLM already configured in RAGFlow (auto-creates `_lorebook_classifier` chat on first use — zero setup, no extra API key). Falls back to fully manual mode if RAGFlow has no LLM configured. Writes via read-merge-write so any auto-generated meta is preserved. **User-driven** — don't initiate from the agent. | §3.4 |
| `lore install-skill [--target <path>] [--yes]` | Copy `skill/` into `~/.claude/skills/lorebook/` (or the override path). | §10.4 |

## Search & fetch

| Command | Purpose | Spec |
|---|---|---|
| `lore search "<query>" [--scope X] [--exact] [--no-auto-broaden] [--limit N] [--similarity 0.2] [--json]` | Tier-walked retrieval. Default scope is `repo`; auto-broaden walks outward. | §4 |
| `lore list [--scope X] [--limit N] [--json]` | List documents in scope (no query). v1 lists the user product's dataset only. | §4 |
| `lore fetch <doc_id> [--out <path>]` | Download a document by `<product-slug>:<doc_id>`. Writes to stdout unless `--out` is given. | §7 |

### Scopes (`--scope` flag)

| Scope | Tiers walked (in order) |
|---|---|
| `repo`     | `repo` |
| `project`  | `repo` → `project-shared` → `siblings` |
| `product`  | + `product-shared` → `cousins` |
| `global`   | + `global` |
| `notes`    | All tiers, with `doc_type=note` instead of regular-doc filter. |

`--exact` reduces a scope to its strict tier (e.g. `--scope project --exact` =
`project-shared` only).

## Notes

| Command | Purpose | Spec |
|---|---|---|
| `lore notes draft [--type T] [--scope L] [--topic ...] [--title T] [--body @-] [--silent]` | Save a draft to `.lorebook/notes/pending/`. `--body @-` reads from stdin. `--silent` prints just the filename. | §9.1 |
| `lore notes pending [--count\|--list] [--json]` | Show pending notes. `--count` prints just the integer; `--list` (default) shows them; `--json` for machine output. | §9.2 |
| `lore notes review` | Interactive batch review: keep / edit / drop / show / quit. `keep` uploads to RAGFlow and removes the pending file. | §9.3 |
| `lore notes search "<query>" [--type T] [--include-superseded] [--limit N] [--similarity 0.2] [--json]` | Search published notes for the user product. Excludes superseded by default. | §9.9 |
| `lore notes get <doc_id> [--json]` | Fetch a note's body to stdout. `--json` returns both parsed (frontmatter + body) and raw bytes. | §9 |
| `lore notes update <doc_id>` | **Not implemented in v1.** RAGFlow has no in-place content-update endpoint. Use `lore notes supersede` instead. | §9.7 |
| `lore notes supersede <old_id> --by <new_id>` | Mark a note as superseded. Sets `note_status=superseded` and `superseded_by` on the old note. | §9.7 |
| `lore notes delete <doc_id> [--yes]` | Hard-delete a note. Interactive confirm unless `--yes`. | §9.7 |

### Note types (8)

`decision` · `gotcha` · `convention` · `open-question` · `lesson` · `experiment`
· `incident` · `glossary`

## Document identifiers

User-facing form: **`<product-slug>:<doc_id>`** (e.g. `sport-wrench:abc123`).
Lorebook resolves the product slug to a backend dataset id via the cached
datasets list.

If a user pastes a raw `<dataset_id>:<doc_id>` from the RAGFlow UI, the CLI
rejects it with a friendly message.

## Output format

All commands accept `--json` for machine-parseable output. **The Claude skill
always passes `--json`.**

## Configuration

Required environment variables:

```dotenv
LOREBOOK_API_BASE=https://your-ragflow.example.com
LOREBOOK_API_KEY=ragflow-xxxxx
```

Optional:

```dotenv
LOREBOOK_PRODUCTS=slug1,slug2          # whitelist (default: all visible)
LOREBOOK_EXTRA_HEADERS=Name=Value,...  # commas in values must be URL-encoded
LOREBOOK_CACHE_TTL_SECONDS=3600
LOREBOOK_DEFAULT_SIMILARITY=0.2
LOREBOOK_DEFAULT_PAGE_SIZE=10
```

Resolution chain (highest precedence first):

1. Process env (`LOREBOOK_*`)
2. `LOREBOOK_ENV_FILE` if set
3. `./.env` in cwd
4. Nearest `.env` walking up to the enclosing git root
5. `~/.lorebook/.env`

## Anti-noise rules for the skill

The skill (the agent-facing contract in `SKILL.md`) enforces:

- Don't run the same `lore search` query twice in one session — cache results.
- Don't propose the same note twice.
- `lore status` runs once per session; `lore notes pending` likewise.
- Don't initiate destructive note actions (`delete`, `supersede`) without
  explicit user direction.
