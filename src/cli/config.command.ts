import { Command, CommandRunner, Option } from 'nest-commander';
import { LorebookConfig, LorebookConfigService } from '@/shared/infrastructure';

interface ConfigOptions {
  json?: boolean;
}

@Command({
  name: 'config',
  description: 'Print the effective Lorebook configuration (secrets redacted).',
})
export class ConfigCommand extends CommandRunner {
  constructor(private readonly config: LorebookConfigService) {
    super();
  }

  run(_passed: string[], options: ConfigOptions): Promise<void> {
    const cfg = this.config.get();
    const view = redact(cfg);
    if (options.json) {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(view, null, 2));
    } else {
      // eslint-disable-next-line no-console
      console.log(formatHuman(view));
    }
    return Promise.resolve();
  }

  @Option({ flags: '--json', description: 'Emit JSON instead of a human-readable view.' })
  parseJson(): boolean {
    return true;
  }
}

interface RedactedConfig {
  apiBase: string;
  apiKey: string;
  productsWhitelist: string[] | null;
  extraHeaders: Record<string, string>;
  cacheTtlSeconds: number;
  defaultSimilarity: number;
  defaultPageSize: number;
  loadedEnvFiles: string[];
}

function redact(cfg: LorebookConfig): RedactedConfig {
  return {
    apiBase: cfg.apiBase,
    apiKey: redactSecret(cfg.apiKey),
    productsWhitelist: cfg.productsWhitelist,
    extraHeaders: Object.fromEntries(
      Object.entries(cfg.extraHeaders).map(([k, v]) => [k, redactSecret(v)]),
    ),
    cacheTtlSeconds: cfg.cacheTtlSeconds,
    defaultSimilarity: cfg.defaultSimilarity,
    defaultPageSize: cfg.defaultPageSize,
    loadedEnvFiles: cfg.loadedEnvFiles,
  };
}

// Show the first 4 chars and the length so the user can verify which key is loaded
// without exposing the secret. Empty values pass through unchanged.
function redactSecret(value: string): string {
  if (!value) return value;
  if (value.length <= 8) return `***(${value.length})`;
  return `${value.slice(0, 4)}…***(${value.length})`;
}

function formatHuman(cfg: RedactedConfig): string {
  const lines = [
    `apiBase            ${cfg.apiBase}`,
    `apiKey             ${cfg.apiKey}`,
    `productsWhitelist  ${cfg.productsWhitelist ? cfg.productsWhitelist.join(', ') : '(none — all visible datasets)'}`,
    `extraHeaders       ${formatHeaders(cfg.extraHeaders)}`,
    `cacheTtlSeconds    ${cfg.cacheTtlSeconds}`,
    `defaultSimilarity  ${cfg.defaultSimilarity}`,
    `defaultPageSize    ${cfg.defaultPageSize}`,
    '',
    `llm                via RAGFlow's configured LLM (chats_openai passthrough — auto-creates _lorebook_classifier chat on first use)`,
    '',
    'env files loaded (lowest precedence first):',
    ...(cfg.loadedEnvFiles.length === 0 ? ['  (none)'] : cfg.loadedEnvFiles.map((f) => `  - ${f}`)),
  ];
  return lines.join('\n');
}

function formatHeaders(headers: Record<string, string>): string {
  const entries = Object.entries(headers);
  if (entries.length === 0) return '(none)';
  return entries.map(([k, v]) => `${k}=${v}`).join(', ');
}
