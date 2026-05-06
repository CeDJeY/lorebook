import { execSync } from 'node:child_process';
import { confirm, input, select } from '@inquirer/prompts';
import { Command, CommandRunner } from 'nest-commander';
import {
  ProductSlugTakenError,
  SetupProductUseCase,
} from '../../application/setup-product.use-case';
import { InvalidSlugError, isValidSlug } from '../../domain/slug';
import { colors } from '@/shared/infrastructure';

const DEFAULT_EMBEDDING_MODEL = 'jina-embeddings-v4@Jina';

@Command({
  name: 'setup-product',
  arguments: '<slug>',
  description:
    'Create-or-verify a Lorebook product. New slug → prompts and creates the RAGFlow dataset, ' +
    'uploads `_lorebook-config.json`. Existing slug → reports the existing product. Lorebook ' +
    'sets per-doc `meta_fields` automatically when its own commands upload (notes); for docs you ' +
    'upload via the RAGFlow UI you set the meta_fields per-doc in the same UI.',
})
export class SetupProductCommand extends CommandRunner {
  constructor(private readonly setup: SetupProductUseCase) {
    super();
  }

  async run(passed: string[]): Promise<void> {
    const slug = passed[0];
    if (!slug) {
      // eslint-disable-next-line no-console
      console.error('Error: missing product slug. Usage: lore setup-product <slug>');
      process.exit(1);
    }

    let existing: { datasetId: string; datasetName: string } | null;
    try {
      existing = await this.setup.findExistingProduct(slug);
    } catch (err) {
      if (err instanceof InvalidSlugError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }

    if (existing) {
      // Verify mode — slug already exists. Nothing to "verify" against in v1
      // (RAGFlow has no metadata schema; per-doc meta_fields is what matters,
      // and that's `lore audit`'s job — see SPEC §3.4).
      // eslint-disable-next-line no-console
      console.log(
        colors.cyan(
          `Product "${slug}" already exists (dataset "${existing.datasetName}", id=${existing.datasetId}).`,
        ),
      );
      // eslint-disable-next-line no-console
      console.log('Run `lore audit` against this product to find docs missing required meta_fields.');
      return;
    }

    // Create mode — slug is new. Prompt and confirm before any write.
    const embeddingModel = await this.pickEmbeddingModel();
    const initialProject = await promptSlug({
      message: 'First project slug (you can add more later via _lorebook-config.json)',
      defaultSuggestion: slug,
      label: 'project',
    });
    const initialRepository = await promptSlug({
      message: 'First repository slug for that project',
      defaultSuggestion: guessRepoFromGitRemote() ?? `${initialProject}-repo`,
      label: 'repository',
    });

    const description = `Lorebook product: ${slug}`;
    // eslint-disable-next-line no-console
    console.log('');
    // eslint-disable-next-line no-console
    console.log('About to create:');
    // eslint-disable-next-line no-console
    console.log(`  product slug:        ${slug}`);
    // eslint-disable-next-line no-console
    console.log(`  dataset name:        ${slug}`);
    // eslint-disable-next-line no-console
    console.log(`  description:         ${description}`);
    // eslint-disable-next-line no-console
    console.log(`  embedding model:     ${embeddingModel}`);
    // eslint-disable-next-line no-console
    console.log(`  first project:       ${initialProject}`);
    // eslint-disable-next-line no-console
    console.log(`  first repository:    ${initialRepository}`);
    // eslint-disable-next-line no-console
    console.log('');

    const ok = await confirm({ message: 'Proceed?', default: false });
    if (!ok) {
      // eslint-disable-next-line no-console
      console.log('Aborted. Nothing was created.');
      return;
    }

    try {
      const result = await this.setup.execute({
        slug,
        description,
        embeddingModel,
        initialProject,
        initialRepository,
      });
      // eslint-disable-next-line no-console
      console.log(colors.green(`✓ Created dataset "${result.datasetName}" (id=${result.datasetId})`));
      // eslint-disable-next-line no-console
      console.log(colors.green(`✓ Uploaded _lorebook-config.json (id=${result.configDocId})`));
      // eslint-disable-next-line no-console
      console.log('');
      // eslint-disable-next-line no-console
      console.log(colors.bold('Next steps:'));
      // eslint-disable-next-line no-console
      console.log(
        `  1. ${colors.cyan('cd <your-repo> && lore init')}      bootstrap a manifest (product=${slug})`,
      );
      // eslint-disable-next-line no-console
      console.log(
        `  2. Upload your docs into the new dataset via the RAGFlow UI, then ${colors.dim('(this is the per-doc step)')}`,
      );
      // eslint-disable-next-line no-console
      console.log(
        `     set each doc's ${colors.bold('meta_fields')} (scope_level / product / project / repository / doc_type)`,
      );
      // eslint-disable-next-line no-console
      console.log(
        `     in the RAGFlow UI. Lorebook auto-tags notes it authors itself; non-note docs are manual.`,
      );
      // eslint-disable-next-line no-console
      console.log(`  3. ${colors.cyan('lore audit')}                       check for docs missing required meta_fields`);
    } catch (err) {
      if (err instanceof ProductSlugTakenError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  private async pickEmbeddingModel(): Promise<string> {
    const models = await this.setup.listEmbeddingModels();
    if (models.length === 0) {
      // eslint-disable-next-line no-console
      console.log('Could not list embedding models from RAGFlow — falling back to free-form input.');
      return input({
        message: 'Embedding model (format: <name>@<factory>)',
        default: DEFAULT_EMBEDDING_MODEL,
        validate: (v) => v.trim().length > 0 || 'Required.',
      });
    }
    if (models.length === 1) {
      // eslint-disable-next-line no-console
      console.log(`Only one embedding model configured: ${models[0]}. Using it.`);
      return models[0] as string;
    }
    return select({
      message: 'Embedding model',
      default: models.includes(DEFAULT_EMBEDDING_MODEL) ? DEFAULT_EMBEDDING_MODEL : models[0],
      choices: models.map((m) => ({ name: m, value: m })),
    });
  }
}

async function promptSlug(args: {
  message: string;
  defaultSuggestion: string;
  label: string;
}): Promise<string> {
  return input({
    message: args.message,
    default: isValidSlug(args.defaultSuggestion) ? args.defaultSuggestion : undefined,
    validate: (v) => isValidSlug(v.trim()) || `Invalid ${args.label} slug. Use lowercase letters/digits/hyphens, 2–40 chars.`,
  }).then((v) => v.trim());
}

// Mirrors the helper in init.command.ts. Tiny enough that a duplicate is
// preferable to introducing a shared utility module just for this.
function guessRepoFromGitRemote(): string | null {
  try {
    const url = execSync('git remote get-url origin', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    const match = /[/:]([^/:]+?)(?:\.git)?$/.exec(url);
    const candidate = match?.[1] ?? null;
    return candidate && isValidSlug(candidate.toLowerCase()) ? candidate.toLowerCase() : null;
  } catch {
    return null;
  }
}
