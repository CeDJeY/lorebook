import { Inject, Injectable } from '@nestjs/common';
import {
  PRODUCT_CATALOG_READER,
  PRODUCT_CATALOG_WRITER,
  ProductCatalogEntry,
  ProductCatalogReader,
  ProductCatalogWriter,
} from '@/shared/contracts';
import { RepoManifest } from '../domain/entities/repo-manifest';
import {
  MANIFEST_REPOSITORY,
  ManifestRepository,
} from '../domain/ports/manifest.repository.port';

export interface InitInput {
  product: string;
  project: string;
  repository: string;
  // When true, missing project / repository slugs are added to the product
  // catalog before the manifest is written. False is the default — strict
  // validation against the existing catalog.
  allowNewSlugs?: boolean;
}

export class InitValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InitValidationError';
  }
}

@Injectable()
export class InitUseCase {
  constructor(
    @Inject(MANIFEST_REPOSITORY) private readonly manifests: ManifestRepository,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(PRODUCT_CATALOG_WRITER) private readonly catalogWriter: ProductCatalogWriter,
  ) {}

  // Loads the catalog for the chosen product slug, optionally extends it for
  // missing project/repository, validates the result, then writes the manifest.
  // Throws InitValidationError with an actionable message if anything is missing
  // and `allowNewSlugs` was false.
  async execute(input: InitInput): Promise<{ manifestPath: string; created: boolean; catalogExtended: boolean }> {
    const entry = await this.catalogs.getByProductSlug(input.product);
    if (!entry) {
      throw new InitValidationError(
        `No dataset has a \`_lorebook-config.json\` with product="${input.product}". ` +
          `Run \`lore datasets\` to see what's available, then upload a config to the product's dataset (SPEC §3.3).`,
      );
    }

    const projectMissing = !entry.catalog.projects.includes(input.project);
    const reposForProject = entry.catalog.repositories[input.project] ?? [];
    const repositoryMissing = !reposForProject.includes(input.repository);

    let catalogExtended = false;
    if (projectMissing || repositoryMissing) {
      if (!input.allowNewSlugs) {
        if (projectMissing) {
          throw new InitValidationError(
            `Project "${input.project}" is not in product "${input.product}" catalog. ` +
              `Allowed: ${entry.catalog.projects.join(', ')}. ` +
              `Re-run interactively (lore init) and pick "create new", or pass --allow-new-slugs to auto-extend the catalog.`,
          );
        }
        throw new InitValidationError(
          `Repository "${input.repository}" is not in project "${input.project}". ` +
            `Allowed: ${reposForProject.join(', ') || '(none yet)'}. ` +
            `Re-run interactively (lore init) and pick "create new", or pass --allow-new-slugs to auto-extend the catalog.`,
        );
      }

      // Auto-extend allowed. One catalog rewrite covers both project and repo.
      await this.catalogWriter.extend({
        productSlug: input.product,
        ...(projectMissing ? { addProject: input.project } : {}),
        ...(repositoryMissing
          ? { addRepository: { project: input.project, repository: input.repository } }
          : {}),
      });
      catalogExtended = true;
    }

    const created = !this.manifests.exists();
    this.manifests.write(
      new RepoManifest({
        product: input.product,
        project: input.project,
        repository: input.repository,
      }),
    );
    return { manifestPath: this.manifests.path(), created, catalogExtended };
  }

  // Used by the interactive command to populate the product picker.
  listProducts(): Promise<ProductCatalogEntry[]> {
    return this.catalogs.listProducts();
  }

  // Direct catalog extension (used by the interactive "create new" prompt path,
  // which writes the catalog before calling execute()).
  extendCatalog(args: {
    productSlug: string;
    addProject?: string;
    addRepository?: { project: string; repository: string };
  }): Promise<unknown> {
    return this.catalogWriter.extend(args);
  }
}
