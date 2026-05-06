// Cross-module read access to `.lorebook/manifest.json`.
//
// The manifest is owned by the `manifest` module (write side: `lore init`),
// but search/audit/fetch all need to know "what repo am I?" without injecting
// manifest's services directly. So manifest binds this port to its filesystem
// adapter and exports it globally — see manifest/manifest.module.ts.

export const MANIFEST_READER = Symbol('ManifestReader');

export interface RepoManifestSelf {
  product: string;
  project: string;
  repository: string;
}

export interface RepoManifestData {
  self: RepoManifestSelf;
  defaultScope: 'repo' | 'project' | 'product' | 'global';
  autoBroaden: boolean;
}

export interface ManifestReader {
  // The manifest path on disk, regardless of presence — used in error messages.
  path(): string;
  exists(): boolean;
  // Returns the primitive manifest shape, or null if missing/malformed.
  // Distinct name from ManifestRepository.read() (which returns the entity).
  readData(): RepoManifestData | null;
}
