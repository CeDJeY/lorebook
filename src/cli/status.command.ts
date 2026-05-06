import { Inject } from '@nestjs/common';
import { Command, CommandRunner, Option } from 'nest-commander';
import { ListDatasetsUseCase } from '@/modules/dataset-setup';
import { ListPendingNotesUseCase } from '@/modules/notes';
import { MANIFEST_READER, ManifestReader } from '@/shared/contracts';
import { LorebookConfigService } from '@/shared/infrastructure';

interface StatusOptions {
  json?: boolean;
}

interface StatusReport {
  api: { ok: true; lorebook_products_visible: number } | { ok: false; error: string };
  manifest:
    | {
        present: true;
        path: string;
        product: string;
        project: string;
        repository: string;
      }
    | { present: false; path: string };
  pending_notes_count: number;
}

@Command({
  name: 'status',
  description: 'Show backend connectivity, active manifest, and pending-notes count.',
})
export class StatusCommand extends CommandRunner {
  constructor(
    private readonly config: LorebookConfigService,
    private readonly listDatasets: ListDatasetsUseCase,
    private readonly pending: ListPendingNotesUseCase,
    @Inject(MANIFEST_READER) private readonly manifest: ManifestReader,
  ) {
    super();
  }

  async run(_passed: string[], options: StatusOptions): Promise<void> {
    const report = await this.collect();
    if (options.json) {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(report, null, 2));
    } else {
      // eslint-disable-next-line no-console
      console.log(formatHuman(report));
    }
  }

  private async collect(): Promise<StatusReport> {
    let api: StatusReport['api'];
    try {
      const cfg = this.config.get();
      const ds = await this.listDatasets.execute();
      // ds.length is now the count of Lorebook products (datasets with a parsable
      // _lorebook-config.json) — non-Lorebook datasets are filtered out by
      // ListDatasetsUseCase by default. The whitelist takes precedence when set.
      api = {
        ok: true,
        lorebook_products_visible: cfg.productsWhitelist ? cfg.productsWhitelist.length : ds.length,
      };
    } catch (err) {
      api = { ok: false, error: err instanceof Error ? err.message : String(err) };
    }

    const manifestData = this.manifest.readData();
    const manifestPath = this.manifest.path();

    return {
      api,
      manifest: manifestData
        ? {
            present: true,
            path: manifestPath,
            product: manifestData.self.product,
            project: manifestData.self.project,
            repository: manifestData.self.repository,
          }
        : { present: false, path: manifestPath },
      pending_notes_count: this.pending.count(),
    };
  }

  @Option({ flags: '--json', description: 'Emit JSON instead of a human-readable view.' })
  parseJson(): boolean {
    return true;
  }
}

function formatHuman(r: StatusReport): string {
  const lines: string[] = [];
  if (r.api.ok) {
    lines.push(`api               OK · ${r.api.lorebook_products_visible} Lorebook product(s) visible`);
  } else {
    lines.push(`api               FAIL · ${r.api.error}`);
  }
  if (r.manifest.present) {
    lines.push(
      `manifest          ${r.manifest.path}`,
      `  product         ${r.manifest.product}`,
      `  project         ${r.manifest.project}`,
      `  repository      ${r.manifest.repository}`,
    );
  } else {
    lines.push(`manifest          (none — run \`lore init\` to create one)`);
  }
  lines.push(`pending notes     ${r.pending_notes_count}`);
  if (r.pending_notes_count > 0) {
    lines.push('  Run `lore notes review` to triage.');
  }
  return lines.join('\n');
}
