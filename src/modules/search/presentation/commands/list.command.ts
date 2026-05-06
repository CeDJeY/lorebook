import { Command, CommandRunner, Option } from 'nest-commander';
import { USER_SCOPES, UserScope } from '@/shared/domain';
import { ListUseCase } from '../../application/list.use-case';
import { ManifestRequiredError } from '../../application/search.use-case';

interface ListOptions {
  scope?: string;
  limit?: number;
  json?: boolean;
}

@Command({
  name: 'list',
  description: 'List documents in scope (no query). v1 lists the user product\'s dataset only.',
})
export class ListCommand extends CommandRunner {
  constructor(private readonly list: ListUseCase) {
    super();
  }

  async run(_passed: string[], options: ListOptions): Promise<void> {
    const scope = parseScope(options.scope);
    try {
      const items = await this.list.execute({ scope, limit: options.limit ?? 50 });
      if (options.json) {
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(items, null, 2));
      } else if (items.length === 0) {
        // eslint-disable-next-line no-console
        console.log('(no documents)');
      } else {
        for (const i of items) {
          // eslint-disable-next-line no-console
          console.log(`${i.docId}  ${i.docName}`);
        }
      }
    } catch (err) {
      if (err instanceof ManifestRequiredError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  @Option({ flags: '--scope <name>', description: `One of: ${USER_SCOPES.join(', ')} (default: repo).` })
  parseScopeOpt(val: string): string {
    return val;
  }
  @Option({ flags: '--limit <n>', description: 'Max documents (default 50).' })
  parseLimit(val: string): number {
    return Number(val);
  }
  @Option({ flags: '--json', description: 'Emit JSON instead of a human-readable view.' })
  parseJson(): boolean {
    return true;
  }
}

function parseScope(value: string | undefined): UserScope {
  if (!value) return 'repo';
  if (!(USER_SCOPES as readonly string[]).includes(value)) {
    throw new Error(`Invalid --scope "${value}". Expected one of: ${USER_SCOPES.join(', ')}.`);
  }
  return value as UserScope;
}
