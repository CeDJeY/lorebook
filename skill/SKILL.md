---
name: lorebook
description: |
  Cross-repository documentation retrieval and persistent project memory for
  this codebase. Invoke whenever the user asks how a system works, what a
  convention is, where something is documented, or for any spec / architecture /
  API / runbook / ADR / decision question that the immediate working files
  don't answer. Also invoke to capture decisions, gotchas, and conventions as
  durable notes the user can review later. Always read local files first; reach
  for `lore search` only when local files don't have the answer. The current
  repository's documentation scope lives in `.lorebook/manifest.json` at the
  repo root — its absence means Lorebook hasn't been bootstrapped here yet.
license: MIT
metadata:
  version: '0.1.0'
---

# Lorebook — documentation memory for AI coding agents

You are working in a repo that uses **Lorebook** — a CLI (`lore`) that fronts a
shared documentation store (RAGFlow in v1). Documents are organized as
**product → project → repository** and tagged with per-document `meta_fields`
that drive a tiered search model: Lorebook starts at the current repo and
broadens outward (project → siblings → product → cousins → global) until it
finds something useful.

## The mental model in one paragraph

Lorebook search is **strictly tier-filtered**. Every search hit comes back
annotated with which *tier* it lives in. A document is searchable only if its
`meta_fields` are tagged correctly — at minimum `scope_level`, `product`,
`project`, `repository`, and `doc_type`. **Untagged documents exist but are
invisible to `lore search`**; that is a feature, not a bug — it prevents
strangers' docs from polluting results. `lore audit` is the diagnostic for
"why isn't this doc showing up."

## Hard rules — apply without exception

- **Always pass `--json`** to every `lore` command. The human-readable output
  is for users, not for you. Parse JSON.
- **Doc identifiers are `<product-slug>:<doc_id>`.** Never expose raw RAGFlow
  ids or dataset ids to the user.
- **Local files first.** Only call `lore search` after you've checked the
  current repo's working files / `docs/` / `README.md`.
- **Cite with the tier.** Every Lorebook citation should say which tier the
  doc came from (see [Citations](#citations)).
- **Cache lore results in your context.** Don't repeat the same `lore search`
  query twice in one session.

If `lore` isn't installed (the command isn't on PATH), say so once and fall
back to local-files-only mode — don't try further `lore` invocations.

## On session start (run once, max)

Call `lore status --json` exactly once near the start of any session that
touches documentation. From the response:

```json
{
  "api": { "ok": true, "lorebook_products_visible": 1 },
  "manifest": { "present": true, "path": "...", "product": "...", "project": "...", "repository": "..." },
  "pending_notes_count": 0
}
```

- `api.ok === false` → Lorebook backend is unreachable. Mention briefly (one
  line; the user may not care). Continue with local-files-only mode.
- `manifest.present === false` → suggest *once*: "this repo isn't wired up to
  Lorebook yet — run `lore init` to bootstrap." Then drop it.
- `pending_notes_count > 0` → mention *once*: "You have N pending notes from
  earlier sessions — run `lore notes review` to triage them." Don't list
  contents. Don't repeat in the same session.

Never call `lore status` again. Never call `lore notes pending` more than once
per session unless the user explicitly asks.

## Answering documentation questions

When the user asks "how does X work?", "where is Y documented?", "what's our
convention for Z?", any architectural / API / runbook question, or anything
that smells like reference material:

1. **Local first — use whatever search and file-reading tools you have.**
   Lorebook is a *fallback* for when the repo's own files don't answer the
   question. If the file the user is editing, the obvious doc directories
   (`docs/`, `README.md`, etc.), or your native code-search surfaces a clear
   answer, use that. Don't reach for `lore` if you don't need to — local
   answers are faster, more current, and cited from the user's own tree.
2. **Lorebook second.** When local search comes up short:
   ```
   lore search "<concise focused query>" --json
   ```
   Default scope is `repo` and Lorebook auto-broadens outward until results
   appear. The response includes `results[]` (each with `tier`, `doc_id`,
   `title`, `similarity`, `snippet`), `tiers_walked`, and `stopped_at_tier`.
3. **Fetch and read the source.** When a search hit looks promising:
   ```
   lore fetch <doc_id> --out /tmp/<basename>.md
   ```
   Then open the file with whatever file-reading tool you have. Don't fetch
   hits you don't intend to read.
4. **Cite by tier** (see [Citations](#citations)).

### When `lore search` returns nothing useful

Try in order:
1. Reformulate the query (different keywords, broader phrasing).
2. Bump the scope: `lore search "<q>" --scope project --json`.
3. Lower the similarity floor: `--similarity 0.1`.
4. Check whether the relevant doc *exists but is untagged* — see [Pitfalls](#common-pitfalls).
5. Tell the user honestly that no relevant docs were found at the broadest
   scope (don't fabricate).

### Scope and broadening flags

- Default = auto-broaden from `repo`. Just `lore search "<q>" --json` is right
  most of the time.
- `--scope project|product|global` to start at a higher tier.
- `--exact` to restrict to the strictly-shared layer of a scope (e.g.
  `--scope project --exact` returns only project-shared docs, skipping the
  current repo's docs).
- `--no-auto-broaden` to stay at the chosen scope. Useful when the user wants
  "only product-shared answers, don't show me a sibling-repo workaround."
- `--limit N` (default 10), `--similarity 0.0..1.0` (default 0.2).

### Notes vs regular search

- `lore search` excludes notes by default (regular docs only).
- `lore notes search "<q>" --json` searches *only* notes (decisions, gotchas,
  conventions, etc.). Use this when the user asks "did we ever decide X?" or
  "is there a known gotcha about Y?".
- Notes search excludes superseded notes by default. Pass `--include-superseded`
  if the user wants the full history.

## Capturing notes

Lorebook's notes are durable project memory — the trace of decisions, gotchas,
and conventions that future sessions (yours and others') can pull up. Capture
them when warranted, and **do not over-capture**.

### When to capture (any of these triggers)

- The user makes a deliberate **architectural choice** ("we'll use X over Y").
- The user states a **project convention** ("we always validate at the boundary").
- A long debugging session resolves with a **non-obvious root cause**.
- The user flags a **gotcha** worth remembering.
- The user leaves an **open question** that should be revisited.
- A **production/staging incident** teaches a lesson worth keeping.

The bar: *"would someone searching for this in 3 months thank us for capturing it?"*

### When NOT to capture

- Routine code changes / refactors.
- Trivial bugfixes ("typo in variable name").
- Things any reader of the code would already know from reading it.
- In-flight discussions where the conclusion isn't settled.
- Personal preferences with no team consensus.
- Anything you've already proposed once in this session.

### How to capture (two flavors)

**SMALL** — one fact, < ~50 words of rationale, low ambiguity. Save silently:

```
echo "$BODY" | lore notes draft \
  --type <type> \
  --scope <project|product|repo> \
  --title "<concise title>" \
  --topic <slug> --topic <slug> \
  --body "@-" --silent
```

`--silent` keeps console output to one line. Mention it to the user briefly:
*"Drafted as a note — review with `lore notes review` when you're ready."*

**SUBSTANTIAL** — architectural decision, multi-step reasoning, or unclear
scope. Render the proposed body inline first, then ask: *keep / draft / edit /
skip*. Default to **draft** (saves to pending queue) if the user doesn't
explicitly say `keep`. Don't push for `keep` — the user can review later.

### Note types — pick the most specific

| `--type` | Use when |
|---|---|
| `decision` | Deliberate architectural choice ("we'll use X over Y"). |
| `gotcha` | Non-obvious behavior, edge case, or footgun. |
| `convention` | Team/codebase rule ("we always validate at the boundary"). |
| `open-question` | Something unresolved that needs follow-up. |
| `lesson` | Retrospective insight from a debugging session. |
| `experiment` | An exploration with an outcome (failed experiments are valuable). |
| `incident` | What we learned from a production / staging incident. |
| `glossary` | Codebase-specific term definition. |

If genuinely unsure, prefer `decision` (broadest catch-all). Never invent new
types.

### Note `--scope` (which hierarchy fields go on the note)

Pick based on **how broadly the note applies**:

- `--scope repo` — applies only to the current repository (default if you
  don't specify).
- `--scope project` — applies to every repo in the project.
- `--scope product` — applies across the product, regardless of project.
- `--scope global` — cross-product universal. **Almost never appropriate** —
  if you're tempted, you're probably wrong; use `product` instead.

### Topics — multi-word slugs are fine

```
--topic auth-jwt --topic session-cookies --topic background-jobs
```

Topics are free-form for v1 (no enum), so favor descriptive multi-word slugs
over single generic words ("auth" alone is too broad). Multiple `--topic`
flags allowed. They make notes findable via `lore notes search` later.

## Note lifecycle commands

| Command | When to use |
|---|---|
| `lore notes draft …` | Save a draft. SMALL → with `--silent`. SUBSTANTIAL → render inline first. |
| `lore notes pending --count` | Quick check; max once per session unless user asks. |
| `lore notes review` | **User-driven, interactive.** Don't drive this yourself. Mention it once if pending count > 0. |
| `lore notes search "<q>" --json` | Find existing notes by topic / keyword. Excludes superseded by default. |
| `lore notes get <doc_id> --json` | Read a note's body + frontmatter. |
| `lore notes supersede <old> --by <new>` | Mark a note replaced. Sets `note_status=superseded` and `superseded_by`. **User must ask** — don't initiate. |
| `lore notes delete <id>` | Hard delete (no archive). **User must ask explicitly** — never initiate. |

`lore notes update` is **not implemented** in v1 — RAGFlow has no in-place
content-update endpoint. For content edits, draft a new note and use
`supersede`, which preserves history.

## Anti-noise rules — don't violate

- **One `lore status` per session.** Cache the result.
- **One `lore notes pending` per session** (unless user explicitly asks again).
- **No repeated `lore search` queries.** If you searched once and got results,
  reuse them. If you got nothing, reformulate before retrying.
- **No duplicate note proposals.** Once you've offered to capture a fact in
  this session, don't re-offer it later.
- **Never initiate destructive note actions** (`supersede`, `delete`) — the
  user has to ask for them clearly.
- **Don't fetch every search hit.** Fetch only the ones you'll actually read.
- **Don't propose notes for trivial things.** Re-read the "When NOT to capture"
  list above before suggesting one.

## Citations

When you cite a Lorebook doc in your response, name the doc title and the tier:

> *"From the project-shared spec `Queue retry policy (ESW 2.0)`: …"*
> *"A sibling repo's runbook (`esw-worker / RUNBOOK_DLQ.md`) says: …"*
> *"From a product-wide ADR: `Auth: JWT over session cookies`."*

The tier annotation is *load-bearing* — it tells the user how authoritative the
source is. A `repo` tier doc is the current repo's truth. A `siblings` tier
doc is some other repo's choice that may not apply here. A `product-shared`
doc is the canonical answer.

If the user asks for the original source: `lore fetch <doc_id> --out <path>`
and reference the file path you wrote it to.

## Common pitfalls

### "I uploaded a doc but `lore search` doesn't find it"

The doc is **untagged** — its `meta_fields` are empty, so it fails every tier
filter. The doc DOES exist (you can see it in `lore list` and via the RAGFlow
UI), but it's invisible to search until tagged.

Diagnostic + fix path:
```
lore audit --json
```
This lists every untagged or under-tagged doc with the exact missing fields.
Then the user opens the doc in the RAGFlow UI → *Edit metadata* → sets at
minimum `scope_level`, `product`, `project`, `repository`, `doc_type`.
(Notes that Lorebook itself uploads via `lore notes review → keep` are tagged
automatically; this only affects user-uploaded docs.)

### "lore datasets is empty but I have datasets in RAGFlow"

`lore datasets` shows only **Lorebook products** by default — datasets that
contain a `_lorebook-config.json` document. To inspect every visible dataset
(non-Lorebook ones too), pass `--all`. To bootstrap a non-Lorebook dataset
into a Lorebook product, the user runs `lore setup-product <slug>`.

### "lore search returns no results at any scope"

Either (a) no relevant docs exist (fine — say so), or (b) the docs exist but
aren't tagged → check `lore audit`, or (c) the similarity threshold is too
high → try `--similarity 0.1`.

### "the user's just edited a doc / uploaded one — why am I seeing stale results?"

Lorebook caches the dataset list at `~/.lorebook/cache/datasets.json` for
1 hour by default. Per-doc content and meta are NOT cached — those come
straight from RAGFlow on each call. If the user reports stale dataset listings,
suggest `lore datasets refresh`.

## User-initiated commands you may suggest (but do not run yourself)

| Command | When to suggest |
|---|---|
| `lore init` | Manifest missing in this repo. Interactive — picks product / project / repository from the catalog with a "+ create new" option for unseen slugs (extends `_lorebook-config.json` automatically with one yes/no confirm). For scripted use: `lore init --product P --project J --repository R [--allow-new-slugs]` — the flag opts in to auto-extending the catalog if the project or repo isn't there yet. |
| `lore setup-product <slug>` | User wants to create a new Lorebook product (= a new RAGFlow dataset wired up). Interactive. |
| `lore audit` | User reports docs not appearing in search; or after bulk uploads to verify tagging. |
| `lore tag` | Interactive companion to `lore audit` — walks each untagged doc with an LLM suggestion (if configured) and lets the user accept/customize/skip. Suggest after `lore audit` shows untagged docs. **Don't drive yourself** — interactive only. |
| `lore install-skill` | User wants to (re)install or update this very skill in `~/.claude/skills/lorebook/`. |
| `lore notes review` | Pending notes > 0 at session start, or after the user has accumulated drafts. |
| `lore datasets refresh` | Stale-cache symptoms. |

## Quick reference

- See [REFERENCE.md](./REFERENCE.md) for full command syntax and flag tables.
- The repo's `.lorebook/manifest.json` defines `self.product`, `self.project`,
  `self.repository` — these are the search defaults.
- Each Lorebook product maps **1:1 to a RAGFlow dataset**. Datasets without a
  `_lorebook-config.json` are silently invisible to Lorebook (intentional).
- The product's vocabulary (allowed projects, repositories, doc_types) lives in
  `_lorebook-config.json` inside the dataset, not in this repo.
