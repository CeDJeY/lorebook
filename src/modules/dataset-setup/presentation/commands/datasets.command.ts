import { Command, CommandRunner, Option } from 'nest-commander';
import { ListDatasetsUseCase } from '../../application/list-datasets.use-case';
import { DatasetsCacheService } from '../../infrastructure/datasets-cache.service';
import { DatasetPresenter } from '../presenters/dataset.presenter';

interface DatasetsOptions {
  json?: boolean;
  refresh?: boolean;
  all?: boolean;
}

@Command({
  name: 'datasets',
  arguments: '[subcommand]',
  argsDescription: { subcommand: 'Pass `refresh` to bust the local datasets cache before fetching.' },
  description:
    'List Lorebook products (datasets containing `_lorebook-config.json`). ' +
    'Pass `--all` to also include non-Lorebook datasets visible to the API key.',
})
export class DatasetsCommand extends CommandRunner {
  constructor(
    private readonly listDatasets: ListDatasetsUseCase,
    private readonly cache: DatasetsCacheService,
  ) {
    super();
  }

  async run(passed: string[], options: DatasetsOptions): Promise<void> {
    const sub = passed[0];
    if (sub && sub !== 'refresh') {
      throw new Error(`Unknown subcommand "${sub}". Did you mean "refresh"?`);
    }
    const forceRefresh = sub === 'refresh' || options.refresh === true;
    if (forceRefresh) this.cache.invalidate();

    const includeNonLorebook = options.all === true;
    const datasets = await this.listDatasets.execute({ forceRefresh, includeNonLorebook });
    if (options.json) {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(datasets.map(DatasetPresenter.toJson), null, 2));
    } else {
      // eslint-disable-next-line no-console
      console.log(DatasetPresenter.toHumanTable(datasets, { includeNonLorebook }));
    }
  }

  @Option({ flags: '--json', description: 'Emit JSON instead of a human-readable table.' })
  parseJson(): boolean {
    return true;
  }

  @Option({ flags: '--refresh', description: 'Bust the local datasets cache before fetching.' })
  parseRefresh(): boolean {
    return true;
  }

  @Option({
    flags: '--all',
    description:
      'Include datasets that are NOT Lorebook products (no `_lorebook-config.json`). ' +
      'Useful when debugging "I uploaded the config but it does not appear".',
  })
  parseAll(): boolean {
    return true;
  }
}
