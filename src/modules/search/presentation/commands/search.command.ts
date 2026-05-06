import { Command, CommandRunner, Option } from 'nest-commander';
import { USER_SCOPES, UserScope, isScopeLevel } from '@/shared/domain';
import { ManifestRequiredError, SearchUseCase } from '../../application/search.use-case';
import { SearchPresenter } from '../presenters/search.presenter';

interface SearchOptions {
  scope?: string;
  exact?: boolean;
  noAutoBroaden?: boolean;
  limit?: number;
  similarity?: number;
  json?: boolean;
}

@Command({
  name: 'search',
  arguments: '<query>',
  description: 'Search documentation across the tier model (SPEC §4).',
})
export class SearchCommand extends CommandRunner {
  constructor(private readonly search: SearchUseCase) {
    super();
  }

  async run(passed: string[], options: SearchOptions): Promise<void> {
    const query = passed[0];
    if (!query) {
      // eslint-disable-next-line no-console
      console.error('Error: missing query. Usage: lore search "<query>"');
      process.exit(1);
    }
    const scope = parseScope(options.scope);
    try {
      const result = await this.search.execute({
        query,
        scope,
        exact: options.exact === true,
        autoBroaden: options.noAutoBroaden !== true,
        limit: options.limit ?? 10,
        similarity: options.similarity ?? 0.2,
      });
      if (options.json) {
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(SearchPresenter.toJson(result), null, 2));
      } else {
        // eslint-disable-next-line no-console
        console.log(SearchPresenter.toHuman(result));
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
  @Option({ flags: '--exact', description: 'Restrict to the strict tier of the chosen scope (SPEC §4.3).' })
  parseExact(): boolean {
    return true;
  }
  @Option({
    flags: '--no-auto-broaden',
    description: "Cap the walk at the scope's base set (SPEC §4.2); collect from all of them instead of walking outward to global.",
  })
  parseNoAutoBroaden(): boolean {
    return true;
  }
  @Option({ flags: '--limit <n>', description: 'Max results (default 10).' })
  parseLimit(val: string): number {
    return Number(val);
  }
  @Option({ flags: '--similarity <n>', description: 'Similarity threshold 0..1 (default 0.2).' })
  parseSimilarity(val: string): number {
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
    // `isScopeLevel` is for the metadata enum (4 values) — different set; helper just here for clarity.
    void isScopeLevel;
    throw new Error(`Invalid --scope "${value}". Expected one of: ${USER_SCOPES.join(', ')}.`);
  }
  return value as UserScope;
}
