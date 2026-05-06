import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { LorebookConfigService } from '@/shared/infrastructure';
import { Dataset } from '../domain/entities/dataset';

const CacheEntrySchema = z.object({
  apiBase: z.string(),
  fetchedAt: z.string(),
  datasets: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      documentCount: z.number(),
      chunkCount: z.number(),
      embeddingModel: z.string().nullable(),
      // Cached so subsequent runs don't re-probe `_lorebook-config.json` on
      // every dataset. null when the dataset isn't a Lorebook product. Older
      // cache files without this field are rejected by zod and re-fetched.
      productSlug: z.string().nullable(),
    }),
  ),
});

type CacheEntry = z.infer<typeof CacheEntrySchema>;

@Injectable()
export class DatasetsCacheService {
  constructor(private readonly config: LorebookConfigService) {}

  read(): Dataset[] | null {
    const cfg = this.config.get();
    const file = this.path();
    if (!fs.existsSync(file)) return null;

    const parsed = this.parse(file);
    if (!parsed) return null;
    if (parsed.apiBase !== cfg.apiBase) return null;

    const ageSeconds = (Date.now() - new Date(parsed.fetchedAt).getTime()) / 1000;
    if (ageSeconds > cfg.cacheTtlSeconds) return null;

    return parsed.datasets.map(
      (d) =>
        new Dataset(
          d.id,
          d.name,
          d.description,
          d.documentCount,
          d.chunkCount,
          d.embeddingModel,
          d.productSlug,
        ),
    );
  }

  write(datasets: Dataset[]): void {
    const cfg = this.config.get();
    const entry: CacheEntry = {
      apiBase: cfg.apiBase,
      fetchedAt: new Date().toISOString(),
      datasets: datasets.map((d) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        documentCount: d.documentCount,
        chunkCount: d.chunkCount,
        embeddingModel: d.embeddingModel,
        productSlug: d.productSlug,
      })),
    };
    const file = this.path();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(entry, null, 2), 'utf8');
  }

  invalidate(): void {
    const file = this.path();
    if (fs.existsSync(file)) fs.rmSync(file);
  }

  path(): string {
    return path.join(os.homedir(), '.lorebook', 'cache', 'datasets.json');
  }

  private parse(file: string): CacheEntry | null {
    try {
      const result = CacheEntrySchema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
      return result.success ? result.data : null;
    } catch {
      return null;
    }
  }
}
