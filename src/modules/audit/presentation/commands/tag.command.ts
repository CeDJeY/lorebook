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
      // eslint-disable-next-line no-console
      console.log(
        `[${i + 1}/${untagged.length}] ${colors.bold(doc.name)}  ${colors.dim(`(${doc.reason})`)}`,
      );

      // Step 1 — action.
      // eslint-disable-next-line no-await-in-loop
      const action = await select({
        message: 'Action',
        choices: [
          { name: 'tag this doc', value: 'tag' },
          { name: 'skip (leave as untagged)', value: 'skip' },
          { name: 'quit (save progress, leave the rest)', value: 'quit' },
        ],
      });

      if (action === 'skip') {
        skipped += 1;
        // eslint-disable-next-line no-console
        console.log(colors.dim('  → skipped (will appear next time)\n'));
        continue;
      }
      if (action === 'quit') {
        cancelled = true;
        break;
      }

      // Step 2 — scope (manual; LLM has no reliable signal for hierarchy).
      // eslint-disable-next-line no-await-in-loop
      const scopeLevel = await select<ScopeLevel>({
        message: 'Scope level',
        choices: SCOPE_CHOICES,
      });

      // Step 3 — doc type. Ask the LLM lazily (after we know the user wants
      // this doc tagged). The LLM only classifies doc_type — scope is already
      // decided. Fall back to a full manual picker on null.
      process.stdout.write(colors.dim('  (asking the LLM about doc type…) '));
      // eslint-disable-next-line no-await-in-loop
      const suggestion = await this.tag.classify({
        datasetId: identity.datasetId,
        documentId: doc.id,
        filename: doc.name,
      });
      process.stdout.write('\r' + ' '.repeat(80) + '\r'); // clear the spinner line

      // eslint-disable-next-line no-await-in-loop
      const docType = await this.pickDocType(suggestion);

      const plan: TagPlan = { documentId: doc.id, filename: doc.name, scopeLevel, docType };

      try {
        // eslint-disable-next-line no-await-in-loop
        const result = await this.tag.apply(plan, identity);
        tagged.push(plan);
        const suffix = result.indexTriggered
          ? colors.dim(' · indexing started in RAGFlow (a few seconds for short docs)')
          : colors.dim(' · doc was already indexed');
        // eslint-disable-next-line no-console
        console.log(
          colors.green(`  ✓ tagged as ${plan.scopeLevel} / ${plan.docType}`) + suffix + '\n',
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
