// Plain-class representation of `.lorebook/manifest.json` per SPEC §5.
//
// Custom scopes are intentionally typed loosely (Record<string, unknown>) — Day 4 only
// reads/writes the `self` block during `lore init`. Search-side commands (Day 5) will
// add a richer custom-scope shape when they need it.
export class RepoManifest {
  constructor(
    public readonly self: { product: string; project: string; repository: string },
    public readonly defaultScope: 'repo' | 'project' | 'product' | 'global' = 'repo',
    public readonly autoBroaden: boolean = true,
    public readonly customScopes: Record<string, unknown> = {},
  ) {}

  toJson(): unknown {
    return {
      $schema: 'https://lorebook.dev/schema/repo.v1.json',
      self: this.self,
      default_scope: this.defaultScope,
      auto_broaden: this.autoBroaden,
      custom_scopes: this.customScopes,
    };
  }
}
