import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Injectable } from '@nestjs/common';
import * as dotenv from 'dotenv';
import { ENV_KEYS } from './env-keys';

export interface LorebookConfig {
  apiBase: string;
  apiKey: string;
  productsWhitelist: string[] | null;
  extraHeaders: Record<string, string>;
  cacheTtlSeconds: number;
  defaultSimilarity: number;
  defaultPageSize: number;
  // Files contributed to the resolved config, in load order (lowest precedence
  // first). Useful for `lore config` to explain where each value came from.
  loadedEnvFiles: string[];
}

const DEFAULT_CACHE_TTL_SECONDS = 3600;
const DEFAULT_SIMILARITY = 0.2;
const DEFAULT_PAGE_SIZE = 10;

@Injectable()
export class LorebookConfigService {
  private cached: LorebookConfig | null = null;
  private loadedEnvFiles: string[] = [];

  get(): LorebookConfig {
    if (this.cached) return this.cached;
    this.loadEnvFiles();
    this.cached = this.resolve();
    return this.cached;
  }

  private loadEnvFiles(): void {
    // Lowest precedence first; dotenv with override:false keeps higher-precedence values.
    // Order matches SPEC §6.1, reversed.
    const candidates = [
      path.join(os.homedir(), '.lorebook', '.env'),
      ...this.walkUpForEnv(process.cwd()),
      path.resolve(process.cwd(), '.env'),
      process.env[ENV_KEYS.ENV_FILE] ? path.resolve(process.env[ENV_KEYS.ENV_FILE] as string) : null,
    ];
    for (const file of candidates) {
      if (file && fs.existsSync(file)) {
        dotenv.config({ path: file, override: false });
        this.loadedEnvFiles.push(file);
      }
    }
  }

  // Returns the single nearest ancestor `.env` between cwd and the enclosing
  // git root (exclusive of cwd, which is loaded separately). If cwd is itself
  // a git root, returns nothing — there are no in-repo ancestors above.
  // Stops at git root or filesystem root, whichever comes first.
  private walkUpForEnv(start: string): string[] {
    if (fs.existsSync(path.join(start, '.git'))) return [];
    const root = path.parse(start).root;
    let dir = path.dirname(start);
    while (dir && dir !== root) {
      const envFile = path.join(dir, '.env');
      if (fs.existsSync(envFile)) return [envFile];
      if (fs.existsSync(path.join(dir, '.git'))) return [];
      dir = path.dirname(dir);
    }
    return [];
  }

  private resolve(): LorebookConfig {
    const apiBase = required(ENV_KEYS.API_BASE).replace(/\/+$/, '');
    const apiKey = required(ENV_KEYS.API_KEY);

    const productsRaw = process.env[ENV_KEYS.PRODUCTS];
    const productsWhitelist = productsRaw
      ? productsRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : null;

    return {
      apiBase,
      apiKey,
      productsWhitelist,
      extraHeaders: parseHeaders(process.env[ENV_KEYS.EXTRA_HEADERS]),
      cacheTtlSeconds: numericEnv(ENV_KEYS.CACHE_TTL_SECONDS, DEFAULT_CACHE_TTL_SECONDS),
      defaultSimilarity: numericEnv(ENV_KEYS.DEFAULT_SIMILARITY, DEFAULT_SIMILARITY),
      defaultPageSize: numericEnv(ENV_KEYS.DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE),
      loadedEnvFiles: [...this.loadedEnvFiles],
    };
  }
}

function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(
      `Missing required env var ${key}. Set it in ./.env, ~/.lorebook/.env, or your shell. See SPEC §6.`,
    );
  }
  return value;
}

function numericEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (Number.isNaN(n)) {
    throw new Error(`${key}="${raw}" is not numeric.`);
  }
  return n;
}

// Format: name1=value1,name2=value2. Commas inside values must be URL-encoded.
function parseHeaders(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const pair of raw.split(',')) {
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    const name = pair.slice(0, eq).trim();
    const value = decodeURIComponent(pair.slice(eq + 1).trim());
    if (name) out[name] = value;
  }
  return out;
}
