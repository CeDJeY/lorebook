import { Global, Module } from '@nestjs/common';
import {
  MANIFEST_READER,
  PRODUCT_CATALOG_READER,
  PRODUCT_CATALOG_WRITER,
} from '@/shared/contracts';
import { RagflowModule, RagflowProductCatalogRepository } from '@/shared/infrastructure';
import { InitUseCase } from './application/init.use-case';
import { MANIFEST_REPOSITORY } from './domain/ports/manifest.repository.port';
import { FilesystemManifestRepository } from './infrastructure/filesystem-manifest.repository';
import { InitCommand } from './presentation/commands/init.command';

// Owns:
//   - `lore init` — interactive (or flag-driven) bootstrap of `.lorebook/manifest.json` (SPEC §5).
//   - The MANIFEST_READER global — search/audit/fetch consume it via @Inject.
//
// Marked @Global so other modules don't need to import ManifestModule explicitly
// to use MANIFEST_READER. The write-side port (MANIFEST_REPOSITORY) and InitUseCase
// are intentionally module-internal.
//
// PRODUCT_CATALOG_WRITER is bound to the same RAGFlow adapter as the reader —
// it implements both ports. Used by `lore init`'s "create new" flow to extend
// `_lorebook-config.json` when the user picks a project/repository slug that
// isn't in the catalog yet.
@Global()
@Module({
  imports: [RagflowModule],
  providers: [
    InitUseCase,
    FilesystemManifestRepository,
    { provide: MANIFEST_REPOSITORY, useExisting: FilesystemManifestRepository },
    { provide: MANIFEST_READER, useExisting: FilesystemManifestRepository },
    { provide: PRODUCT_CATALOG_READER, useExisting: RagflowProductCatalogRepository },
    { provide: PRODUCT_CATALOG_WRITER, useExisting: RagflowProductCatalogRepository },
    InitCommand,
  ],
  exports: [InitUseCase, MANIFEST_READER],
})
export class ManifestModule {}
