import { select } from '@inquirer/prompts';
import { Command, CommandRunner, Option } from 'nest-commander';
import { ScopeLevel } from '@/shared/domain';
import { colors } from '@/shared/infrastructure';
import {
  BulkTagNoManifestError,
  BulkTagUseCase,
  RepoIdentity,
  TagPlan,
  UntaggedDocument,
} from '../../application/bulk-tag.use-case';
import { Classification } from '../../domain/ports/document-classifier.port';

interface TagOptions {
  yes?: boolean;
}

// Outcome of the per-doc interactive prompt. `plan-fresh` calls
// BulkTagUseCase.apply() (manifest-derived patch wipes existing meta);
// `plan-preserve` calls BulkTagUseCase.applyPreservingMeta() (merges with
// existing meta). The two-mode split lets the "incomplete" branch keep any
// custom fields the user had batched in.
type Decision =
  | { type: 'plan-fresh'; plan: TagPlan }
  | { type: 'plan-preserve'; plan: TagPlan; currentMeta: Record<string, unknown> }
  | { type: 'skip' }
  | { type: 'quit' };

const SCOPE_CHOICES: { name: string; value: ScopeLevel }[] = [
  { name: 'repo (this repository only)', value: 'repo' },
  { name: 'project (shared across the project\'s repos)', value: 'project' },
  { name: 'product (shared across the product\'s projects)', value: 'product' },
  { name: 'global (cross-product universal — rare)', value: 'global' },
];

interface DocTypeChoice {
  name: string;
  value: string;
}

const DOC_TYPE_CATALOG: DocTypeChoice[] = [
  { name: 'spec — technical specification / design doc', value: 'spec' },
  { name: 'architecture — system architecture / component diagrams', value: 'architecture' },
  { name: 'api-reference — API endpoints, schemas, SDK', value: 'api-reference' },
  { name: 'runbook — operational procedures, on-call playbooks', value: 'runbook' },
  { name: 'guide — how-to / tutorial / walkthrough', value: 'guide' },
  { name: 'adr — Architecture Decision Record', value: 'adr' },
  { name: 'onboarding — new-engineer onboarding material', value: 'onboarding' },
  { name: 'other — fits none of the above', value: 'other' },
];

@Command({
  name: 'tag',
  description:
    'Interactively tag untagged documents in the current product\'s dataset. ' +
    'Per-doc inline flow — for each doc you choose whether to tag, pick the scope manually, ' +
    'and the LLM suggests the doc type (with manual fallback). Counterpart to `lore audit`.',
})
export class TagCommand extends CommandRunner {
  constructor(private readonly tag: BulkTagUseCase) {
    super();
  }

  async run(_passed: string[], _options: TagOptions): Promise<void> {
    let identity: RepoIdentity;
    try {
      identity = await this.tag.resolveIdentity();
    } catch (err) {
      if (err instanceof BulkTagNoManifestError) {
        // eslint-disable-next-line no-console
        console.error(colors.red(`Error: ${err.message}`));
        process.exit(1);
      }
      throw err;
    }

    const untagged = await this.tag.discover(identity.datasetId);
    if (untagged.length === 0) {
      // eslint-disable-next-line no-console
      console.log(colors.green('✓ No untagged documents in this product. Nothing to do.'));
      return;
    }

    // eslint-disable-next-line no-console
    console.log(
      `Found ${colors.bold(String(untagged.length))} untagged document(s) in ${colors.cyan(identity.product)}.`,
    );
    // eslint-disable-next-line no-console
    console.log(
      colors.dim(
        'Per-doc flow: action → scope (manual) → doc type (LLM-suggested, manual fallback).',
      ),
    );
    // eslint-disable-next-line no-console
    console.log('');

    const tagged: TagPlan[] = [];
    let skipped = 0;
    let cancelled = false;

    for (let i = 0; i < untagged.length; i += 1) {
      const doc = untagged[i] as UntaggedDocument;
      const headerSuffix =
        doc.reason === 'missing-doc-type-only'
          ? colors.dim('(missing only: doc_type)')
          : colors.dim(`(${doc.reason})`);
      // eslint-disable-next-line no-console
      console.log(`[${i + 1}/${untagged.length}] ${colors.bold(doc.name)}  ${headerSuffix}`);

      // eslint-disable-next-line no-await-in-loop
      const decision =
        doc.reason === 'missing-doc-type-only'
          ? await this.runIncompleteFlow(doc, identity)
          : await this.runRegularFlow(doc, identity);

      if (decision.type === 'skip') {
        skipped += 1;
        // eslint-disable-next-line no-console
        console.log(colors.dim('  → skipped (will appear next time)\n'));
        continue;
      }
      if (decision.type === 'quit') {
        cancelled = true;
        break;
      }

      try {
        // eslint-disable-next-line no-await-in-loop
        const result =
          decision.type === 'plan-preserve'
            ? await this.tag.applyPreservingMeta({
                documentId: decision.plan.documentId,
                filename: decision.plan.filename,
                docType: decision.plan.docType,
                currentMeta: decision.currentMeta,
                identity,
              })
            : await this.tag.apply(decision.plan, identity);
        tagged.push(decision.plan);
        const suffix = result.indexTriggered
          ? colors.dim(' · indexing started in RAGFlow (a few seconds for short docs)')
          : colors.dim(' · doc was already indexed');
        // eslint-disable-next-line no-console
        console.log(
          colors.green(`  ✓ tagged as ${decision.plan.scopeLevel} / ${decision.plan.docType}`) +
            suffix +
            '\n',
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        // eslint-disable-next-line no-console
        console.error(colors.red(`  ✗ tag failed: ${msg}\n`));
      }
    }

    // Summary
    // eslint-disable-next-line no-console
    console.log(colors.bold('Summary:'));
    // eslint-disable-next-line no-console
    console.log(`  tagged:    ${colors.green(String(tagged.length))}`);
    // eslint-disable-next-line no-console
    console.log(`  skipped:   ${colors.dim(String(skipped))}`);
    if (cancelled) {
      // eslint-disable-next-line no-console
      console.log(colors.yellow(`  cancelled: ${untagged.length - tagged.length - skipped} doc(s) not processed`));
    }
    // eslint-disable-next-line no-console
    console.log(
      colors.dim(`  Untagged documents will appear again on the next \`lore tag\` run.`),
    );
  }

  // Regular flow: doc has no/incomplete meta. Walk action → scope → LLM-suggested
  // doc_type → apply (which PATCHes a fresh meta-fields object built from the
  // manifest identity, wiping anything the user had set).
  private async runRegularFlow(doc: UntaggedDocument, identity: RepoIdentity): Promise<Decision> {
    const action = await select<'tag' | 'skip' | 'quit'>({
      message: 'Action',
      choices: [
        { name: 'tag this doc', value: 'tag' },
        { name: 'skip (leave as untagged)', value: 'skip' },
        { name: 'quit (save progress, leave the rest)', value: 'quit' },
      ],
    });
    if (action === 'skip') return { type: 'skip' };
    if (action === 'quit') return { type: 'quit' };
    const plan = await this.collectFreshPlan(doc, identity);
    return { type: 'plan-fresh', plan };
  }

  // "Incomplete" flow: doc has scope_level + product (and any required hierarchy
  // fields) but no doc_type — the common case after a batch meta-fields edit
  // in the RAGFlow UI. Offers a doc_type-focused menu that preserves the
  // existing meta on the suggest/manual paths, and falls through to the full
  // regular flow on "clear and start over".
  private async runIncompleteFlow(doc: UntaggedDocument, identity: RepoIdentity): Promise<Decision> {
    const summary = Object.entries(doc.currentMeta)
      .filter(([k, v]) => k !== 'doc_type' && v !== '' && v !== null && v !== undefined)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(' · ');
    if (summary.length > 0) {
      // eslint-disable-next-line no-console
      console.log(colors.dim(`  current: ${summary}`));
    }

    const action = await select<'suggest' | 'manual' | 'clear' | 'skip' | 'quit'>({
      message: 'Action',
      choices: [
        { name: 'suggest doc_type with the LLM (preserve existing fields)', value: 'suggest' },
        { name: 'pick doc_type manually (preserve existing fields)', value: 'manual' },
        { name: 'clear all metadata and start over (full regular flow)', value: 'clear' },
        { name: 'skip (leave as-is)', value: 'skip' },
        { name: 'quit (save progress, leave the rest)', value: 'quit' },
      ],
    });
    if (action === 'skip') return { type: 'skip' };
    if (action === 'quit') return { type: 'quit' };

    if (action === 'clear') {
      // Full regular flow — manifest-derived patch will replace existing meta.
      const plan = await this.collectFreshPlan(doc, identity);
      return { type: 'plan-fresh', plan };
    }

    // suggest / manual — both preserve existing meta and only set doc_type.
    let docType: string;
    if (action === 'suggest') {
      process.stdout.write(colors.dim('  (asking the LLM about doc type…) '));
      const suggestion = await this.tag.classify({
        datasetId: identity.datasetId,
        documentId: doc.id,
        filename: doc.name,
      });
      process.stdout.write('\r' + ' '.repeat(80) + '\r'); // clear the spinner line
      docType = await this.pickDocType(suggestion);
    } else {
      docType = await select<string>({ message: 'Doc type', choices: DOC_TYPE_CATALOG });
    }

    const scopeLevel = doc.currentMeta.scope_level as ScopeLevel; // validated by classifyUntaggedReason
    const plan: TagPlan = { documentId: doc.id, filename: doc.name, scopeLevel, docType };
    return { type: 'plan-preserve', plan, currentMeta: doc.currentMeta };
  }

  // Shared "manual scope → LLM doc_type → manual confirm" sequence. Used by
  // the regular flow and the "clear and start over" path of the incomplete
  // flow. The doc-type picker always waits for Enter — the LLM suggestion
  // pre-highlights the top choice but never auto-submits.
  private async collectFreshPlan(doc: UntaggedDocument, identity: RepoIdentity): Promise<TagPlan> {
    const scopeLevel = await select<ScopeLevel>({
      message: 'Scope level',
      choices: SCOPE_CHOICES,
    });
    process.stdout.write(colors.dim('  (asking the LLM about doc type…) '));
    const suggestion = await this.tag.classify({
      datasetId: identity.datasetId,
      documentId: doc.id,
      filename: doc.name,
    });
    process.stdout.write('\r' + ' '.repeat(80) + '\r');
    const docType = await this.pickDocType(suggestion);
    return { documentId: doc.id, filename: doc.name, scopeLevel, docType };
  }

  // Renders the doc-type picker. When the LLM returned suggestions, they're
  // surfaced at the top (ordered most-applicable first) with the LLM's
  // reasoning shown above. The full catalog is always available below as a
  // fallback. When the LLM returned null, falls back to the catalog directly.
  private async pickDocType(suggestion: Classification | null): Promise<string> {
    if (!suggestion || suggestion.docTypeSuggestions.length === 0) {
      // eslint-disable-next-line no-console
      console.log(
        colors.dim('  LLM: (no usable suggestion — pick the doc type manually)'),
      );
      return select<string>({
        message: 'Doc type',
        choices: DOC_TYPE_CATALOG,
      });
    }

    // eslint-disable-next-line no-console
    console.log(
      `  ${colors.cyan('LLM:')} ${suggestion.docTypeSuggestions
        .map((t) => colors.bold(t))
        .join(', ')}  ${colors.dim('— ' + suggestion.reasoning)}`,
    );

    // Build the picker: LLM suggestions first (highlighted), then a divider,
    // then the rest of the catalog so the user can override.
    const suggested = new Set(suggestion.docTypeSuggestions);
    const otherCatalog = DOC_TYPE_CATALOG.filter((c) => !suggested.has(c.value));
    const choices: DocTypeChoice[] = [
      ...suggestion.docTypeSuggestions.map((t) => {
        const fromCatalog = DOC_TYPE_CATALOG.find((c) => c.value === t);
        const baseName = fromCatalog?.name ?? t;
        return { name: `★ ${baseName}`, value: t };
      }),
      ...otherCatalog,
    ];

    return select<string>({
      message: 'Doc type (★ = LLM suggestion, ordered most-applicable first)',
      default: suggestion.docTypeSuggestions[0],
      choices,
    });
  }

  @Option({ flags: '--yes', description: 'Reserved for future scripted/non-interactive use; currently a no-op.' })
  parseYes(): boolean {
    return true;
  }
}
