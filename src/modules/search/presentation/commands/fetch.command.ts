import * as fs from 'node:fs';
import * as path from 'node:path';
import { Command, CommandRunner, Option } from 'nest-commander';
import { InvalidDocIdError } from '@/shared/domain';
import { FetchTargetNotFoundError, FetchUseCase } from '../../application/fetch.use-case';

interface FetchOptions {
  out?: string;
}

@Command({
  name: 'fetch',
  arguments: '<doc_id>',
  description: 'Download a document by id (<product-slug>:<doc_id>). Writes to stdout unless --out is given.',
})
export class FetchCommand extends CommandRunner {
  constructor(private readonly fetch: FetchUseCase) {
    super();
  }

  async run(passed: string[], options: FetchOptions): Promise<void> {
    const arg = passed[0];
    if (!arg) {
      // eslint-disable-next-line no-console
      console.error('Error: missing doc id. Usage: lore fetch <product-slug>:<doc_id> [--out <path>]');
      process.exit(1);
    }
    try {
      const result = await this.fetch.execute(arg);
      if (options.out) {
        const outPath = path.resolve(options.out);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, result.contentBytes);
        // eslint-disable-next-line no-console
        console.log(`Wrote ${result.contentBytes.length} bytes to ${outPath}`);
      } else {
        process.stdout.write(result.contentBytes);
      }
    } catch (err) {
      if (err instanceof InvalidDocIdError || err instanceof FetchTargetNotFoundError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  @Option({ flags: '--out <path>', description: 'Write to this file instead of stdout.' })
  parseOut(val: string): string {
    return val;
  }
}
