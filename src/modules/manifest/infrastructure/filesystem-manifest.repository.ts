import * as fs from 'node:fs';
import * as path from 'node:path';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ManifestReader, RepoManifestData } from '@/shared/contracts';
import { RepoManifest } from '../domain/entities/repo-manifest';
import { ManifestRepository } from '../domain/ports/manifest.repository.port';

const ManifestFileSchema = z.object({
  $schema: z.string().optional(),
  self: z.object({
    product: z.string().min(1),
    project: z.string().min(1),
    repository: z.string().min(1),
  }),
  default_scope: z.enum(['repo', 'project', 'product', 'global']).optional().default('repo'),
  auto_broaden: z.boolean().optional().default(true),
  custom_scopes: z.record(z.unknown()).optional().default({}),
});

const GITIGNORE_BLOCK = [
  '# Lorebook — keep manifest tracked, ignore the rest of the per-repo state.',
  '/*',
  '!manifest.json',
].join('\n');

@Injectable()
export class FilesystemManifestRepository implements ManifestRepository, ManifestReader {
  private readonly dir = path.resolve(process.cwd(), '.lorebook');
  private readonly file = path.join(this.dir, 'manifest.json');

  path(): string {
    return this.file;
  }

  exists(): boolean {
    return fs.existsSync(this.file);
  }

  read(): RepoManifest | null {
    const data = this.readData();
    if (!data) return null;
    return new RepoManifest(data.self, data.defaultScope, data.autoBroaden);
  }

  // ManifestReader port — returns the primitive shape used cross-module.
  readData(): RepoManifestData | null {
    if (!this.exists()) return null;
    try {
      const parsed = ManifestFileSchema.safeParse(JSON.parse(fs.readFileSync(this.file, 'utf8')));
      if (!parsed.success) return null;
      const m = parsed.data;
      return { self: m.self, defaultScope: m.default_scope, autoBroaden: m.auto_broaden };
    } catch {
      return null;
    }
  }

  write(manifest: RepoManifest): void {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file, `${JSON.stringify(manifest.toJson(), null, 2)}\n`, 'utf8');
    this.ensureGitignore();
  }

  ensureGitignore(): void {
    fs.mkdirSync(this.dir, { recursive: true });
    const gitignorePath = path.join(this.dir, '.gitignore');
    if (!fs.existsSync(gitignorePath)) {
      fs.writeFileSync(gitignorePath, `${GITIGNORE_BLOCK}\n`, 'utf8');
    }
  }
}
