import { RepoManifest } from '../entities/repo-manifest';

export const MANIFEST_REPOSITORY = Symbol('ManifestRepository');

export interface ManifestRepository {
  // The manifest path, regardless of presence — used in error messages.
  path(): string;
  exists(): boolean;
  read(): RepoManifest | null;
  write(manifest: RepoManifest): void;
  // Ensure `.lorebook/` is gitignored except `manifest.json` itself.
  // Idempotent — safe to call on every write.
  ensureGitignore(): void;
}
