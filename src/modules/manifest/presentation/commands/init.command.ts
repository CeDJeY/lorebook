import { execSync } from 'node:child_process';
import { confirm, input, select } from '@inquirer/prompts';
import { Command, CommandRunner, Option } from 'nest-commander';
import { isValidSlug } from '@/modules/dataset-setup';
import { ProductCatalogEntry } from '@/shared/contracts';
import { InitInput, InitUseCase, InitValidationError } from '../../application/init.use-case';

interface InitOptions {
  product?: string;
  project?: string;
  repository?: string;
  allowNewSlugs?: boolean;
  yes?: boolean;
}

const CREATE_NEW = '__create_new__';

@Command({
  name: 'init',
  description:
    'Bootstrap .lorebook/manifest.json. Interactive by default; pass --product/--project/--repository to skip prompts. ' +
    'Pass --allow-new-slugs (or pick "create new" interactively) to auto-extend the product catalog when the project ' +
    'or repository is new.',
})
export class InitCommand extends CommandRunner {
  constructor(private readonly init: InitUseCase) {
    super();
  }

  async run(_passed: string[], options: InitOptions): Promise<void> {
    let input: InitInput;
    try {
      input = await this.gatherInput(options);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }

    try {
      const result = await this.init.execute(input);
      // eslint-disable-next-line no-console
      console.log(
        `${result.created ? 'Created' : 'Updated'} manifest at ${result.manifestPath}\n` +
          `  product:    ${input.product}\n  project:    ${input.project}\n  repository: ${input.repository}` +
          (result.catalogExtended ? `\n  (also extended ${input.product}'s catalog with new project/repository)` : ''),
      );
    } catch (err) {
      if (err instanceof InitValidationError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  private async gatherInput(options: InitOptions): Promise<InitInput> {
    if (options.product && options.project && options.repository) {
      return {
        product: options.product,
        project: options.project,
        repository: options.repository,
        allowNewSlugs: options.allowNewSlugs === true,
      };
    }
    if (options.product || options.project || options.repository) {
      throw new Error(
        'For non-interactive init, pass all three: --product, --project, --repository. ' +
          'Run without flags for interactive mode.',
      );
    }

    const products = await this.init.listProducts();
    if (products.length === 0) {
      throw new InitValidationError(
        'No Lorebook products discovered. SPEC §2.1 — each Lorebook product maps 1:1 to a RAGFlow dataset; ' +
          'a dataset becomes a Lorebook product when you upload `_lorebook-config.json` into it. ' +
          'Steps: (1) `lore datasets` to see what exists; (2) decide which dataset is THIS product, or create a new dataset for it; ' +
          '(3) fill out `scripts/_lorebook-config.template.json` with your product/project/repository slugs; ' +
          '(4) upload it (filename must be exactly `_lorebook-config.json`) into that dataset via the RAGFlow UI; (5) re-run `lore init`. ' +
          'You can have many datasets, but at most one Lorebook product per dataset and a unique product slug per dataset.',
      );
    }

    const product = await select({
      message: 'Product',
      choices: products.map((p) => ({
        name: `${p.catalog.product}  (${p.datasetName})`,
        value: p.catalog.product,
      })),
    });

    const chosen = products.find((p) => p.catalog.product === product) as ProductCatalogEntry;

    // PROJECT — pick existing or "create new"
    const project = await this.pickOrCreateSlug({
      message: 'Project',
      existing: chosen.catalog.projects,
      label: 'project',
    });
    const isNewProject = !chosen.catalog.projects.includes(project);

    // REPOSITORY — same flow, scoped to the chosen project (which may be brand new)
    const reposForProject = isNewProject ? [] : chosen.catalog.repositories[project] ?? [];
    const guess = guessRepoFromGitRemote();
    const repository = await this.pickOrCreateSlug({
      message: 'Repository',
      existing: reposForProject,
      label: 'repository',
      defaultSuggestion: guess,
      annotation: (slug) => (slug === guess ? ' (from git remote)' : ''),
    });
    const isNewRepository = !reposForProject.includes(repository);

    // If we're about to mutate the catalog, confirm — this is a delete + reupload
    // of `_lorebook-config.json`, the doc id changes, and other repos using the
    // same product see the new catalog immediately.
    if (isNewProject || isNewRepository) {
      const additions: string[] = [];
      if (isNewProject) additions.push(`project="${project}"`);
      if (isNewRepository) additions.push(`repository="${repository}" under project "${project}"`);
      const ok = await confirm({
        message: `Extend ${product}'s catalog with ${additions.join(' and ')}? (re-uploads _lorebook-config.json into the dataset)`,
        default: true,
      });
      if (!ok) {
        throw new InitValidationError(
          'Aborted — catalog not extended, manifest not written. Pick existing slugs or rerun and confirm.',
        );
      }
    }

    return {
      product,
      project,
      repository,
      allowNewSlugs: isNewProject || isNewRepository,
    };
  }

  // Renders a select with the existing slugs plus a "create new" option.
  // If "create new" is chosen, prompts for a slug with format validation.
  private async pickOrCreateSlug(args: {
    message: string;
    existing: string[];
    label: string;
    defaultSuggestion?: string | null;
    annotation?: (slug: string) => string;
  }): Promise<string> {
    // Build choices: existing slugs first, then a divider-ish "create new" entry.
    const annotated = args.existing.map((slug) => ({
      name: `${slug}${args.annotation?.(slug) ?? ''}`,
      value: slug,
    }));
    const choices = [
      ...annotated,
      { name: '+ create new (extend catalog)', value: CREATE_NEW },
    ];

    const defaultValue =
      args.defaultSuggestion && args.existing.includes(args.defaultSuggestion)
        ? args.defaultSuggestion
        : args.existing.length === 0
          ? CREATE_NEW
          : undefined;

    const picked = await select({
      message: args.message,
      default: defaultValue,
      choices,
    });

    if (picked !== CREATE_NEW) return picked;

    // "create new" branch — prompt for a slug
    return input({
      message: `New ${args.label} slug`,
      default: args.defaultSuggestion && isValidSlug(args.defaultSuggestion) ? args.defaultSuggestion : undefined,
      validate: (v) =>
        isValidSlug(v.trim()) || `Invalid ${args.label} slug. Use lowercase letters/digits/hyphens, 2–40 chars, no consecutive hyphens.`,
    }).then((v) => v.trim());
  }

  @Option({ flags: '--product <slug>', description: 'Product slug (skip the product prompt).' })
  parseProduct(val: string): string {
    return val;
  }

  @Option({ flags: '--project <slug>', description: 'Project slug (skip the project prompt).' })
  parseProject(val: string): string {
    return val;
  }

  @Option({ flags: '--repository <slug>', description: 'Repository slug (skip the repository prompt).' })
  parseRepository(val: string): string {
    return val;
  }

  @Option({
    flags: '--allow-new-slugs',
    description:
      'Auto-extend the product catalog if --project or --repository are new. ' +
      'Without this flag, missing slugs error out (default — strict validation).',
  })
  parseAllowNewSlugs(): boolean {
    return true;
  }

  @Option({ flags: '--yes', description: 'Confirmation flag (currently a no-op; reserved for future destructive paths).' })
  parseYes(): boolean {
    return true;
  }
}

function guessRepoFromGitRemote(): string | null {
  try {
    const url = execSync('git remote get-url origin', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    // Match the trailing path segment, dropping `.git`. Handles SSH (git@host:owner/repo.git)
    // and HTTPS (https://host/owner/repo.git).
    const match = /[/:]([^/:]+?)(?:\.git)?$/.exec(url);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}
