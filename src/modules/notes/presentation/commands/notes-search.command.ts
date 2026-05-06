import { SubCommand, CommandRunner, Option } from 'nest-commander';
import { SearchHit } from '@/modules/search';
import {
  NotesSearchManifestRequiredError,
  SearchNotesUseCase,
} from '../../application/search-notes.use-case';
import { NOTE_TYPES } from '../../domain/value-objects/note-type';

interface NotesSearchOptions {
  type?: string;
  includeSuperseded?: boolean;
  limit?: number;
  similarity?: number;
  json?: boolean;
}

@SubCommand({
  name: 'search',
  arguments: '<query>',
  description: 'Search notes (doc_type=note) for the user product. Excludes superseded by default.',
})
export class NotesSearchCommand extends CommandRunner {
  constructor(private readonly search: SearchNotesUseCase) {
    super();
  }

  async run(passed: string[], options: NotesSearchOptions): Promise<void> {
    const query = passed[0];
    if (!query) {
      // eslint-disable-next-line no-console
      console.error('Error: missing query. Usage: lore notes search "<query>"');
      process.exit(1);
    }
    try {
      const result = await this.search.execute({
        query,
        noteType: options.type,
        includeSuperseded: options.includeSuperseded === true,
        limit: options.limit ?? 10,
        similarity: options.similarity ?? 0.2,
      });
      if (options.json) {
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(result.hits.map(toJson), null, 2));
      } else {
        printHuman(result.hits);
      }
    } catch (err) {
      if (err instanceof NotesSearchManifestRequiredError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  @Option({ flags: '--type <name>', description: `Filter by note_type (one of: ${NOTE_TYPES.join(', ')}).` })
  parseType(val: string): string {
    return val;
  }
  @Option({ flags: '--include-superseded', description: 'Include notes with note_status=superseded (default excludes).' })
  parseIncludeSuperseded(): boolean {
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

function printHuman(hits: SearchHit[]): void {
  if (hits.length === 0) {
    // eslint-disable-next-line no-console
    console.log('(no notes match)');
    return;
  }
  for (const h of hits) {
    // eslint-disable-next-line no-console
    console.log(`${h.docName}  (sim=${h.similarity.toFixed(2)})`);
    // eslint-disable-next-line no-console
    console.log(`  id: ${h.docId}`);
    const snippet = h.snippet.replace(/\s+/g, ' ').slice(0, 200);
    if (snippet) {
      // eslint-disable-next-line no-console
      console.log(`  ${snippet}${snippet.length >= 200 ? '…' : ''}`);
    }
    // eslint-disable-next-line no-console
    console.log('');
  }
}

function toJson(h: SearchHit) {
  return { doc_id: h.docId, title: h.docName, similarity: h.similarity, snippet: h.snippet };
}
