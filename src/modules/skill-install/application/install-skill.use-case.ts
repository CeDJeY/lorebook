import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Injectable } from '@nestjs/common';

export interface InstallSkillResult {
  source: string;
  target: string;
  filesWritten: string[];
}

export class SkillSourceNotFoundError extends Error {
  constructor(triedPaths: string[]) {
    super(
      `Could not locate the bundled \`skill/\` directory. Looked in:\n${triedPaths
        .map((p) => `  - ${p}`)
        .join('\n')}\nIf this is a development checkout, run \`yarn build\` first.`,
    );
    this.name = 'SkillSourceNotFoundError';
  }
}

@Injectable()
export class InstallSkillUseCase {
  // Default install location — Claude Code (CLI, JetBrains, VS Code) all read
  // skills from ~/.claude/skills/<name>/. SPEC §10.4.
  static readonly DEFAULT_TARGET = path.join(os.homedir(), '.claude', 'skills', 'lorebook');

  execute(input: { target?: string } = {}): InstallSkillResult {
    const source = locateSource();
    const target = path.resolve(input.target ?? InstallSkillUseCase.DEFAULT_TARGET);
    const filesWritten = copyDirectory(source, target);
    return { source, target, filesWritten };
  }
}

// Locate the bundled `skill/` directory. When running from a published npm
// package, dist/main.js sits next to skill/ inside <pkg-root>. When running
// from a dev checkout, dist/main.js is under <repo>/dist/ with skill/ at the
// repo root. Try both shapes.
function locateSource(): string {
  const tried: string[] = [];
  const candidates = [
    // Shipped package: <pkg>/dist/main.js → ../skill
    path.resolve(__dirname, '..', 'skill'),
    // Webpack-bundled but not minified: same shape as above
    path.resolve(__dirname, '..', '..', 'skill'),
    // Cwd fallback (dev runs)
    path.resolve(process.cwd(), 'skill'),
  ];
  for (const candidate of candidates) {
    tried.push(candidate);
    if (fs.existsSync(path.join(candidate, 'SKILL.md'))) return candidate;
  }
  throw new SkillSourceNotFoundError(tried);
}

// Recursive copy. Returns the relative paths of files written (for reporting).
function copyDirectory(source: string, target: string): string[] {
  fs.mkdirSync(target, { recursive: true });
  const written: string[] = [];
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const srcPath = path.join(source, entry.name);
    const destPath = path.join(target, entry.name);
    if (entry.isDirectory()) {
      const nested = copyDirectory(srcPath, destPath);
      written.push(...nested.map((p) => path.join(entry.name, p)));
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      written.push(entry.name);
    }
  }
  return written;
}
