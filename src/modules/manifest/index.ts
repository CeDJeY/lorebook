/**
 * Public API surface of the manifest module.
 *
 * Cross-module imports MUST come through this barrel — never deep paths
 * into `domain/`, `application/`, etc. (enforced by validate-isolation.sh).
 */
export { ManifestModule } from './manifest.module';
export { RepoManifest } from './domain/entities/repo-manifest';
