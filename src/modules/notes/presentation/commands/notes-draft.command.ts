import { SubCommand, CommandRunner, Option } from 'nest-commander';
import { ScopeLevel } from '@/shared/domain';
import { DraftNoteUseCase, NotesNoManifestError } from '../../application/draft-note.use-case';
import { NOTE_TYPES, NoteType, isNoteType } from '../../domain/value-objects/note-type';

interface DraftOptions {
  type?: string;
  scope?: string;
  topic?: string[];
  title?: string;
  body?: string;          // raw text or "@-" to read from stdin
  silent?: boolean;
}

@SubCommand({
  name: 'draft',
  description: 'Create a pending note in .lorebook/notes/pending/ (no RAGFlow upload).',
})
export class NotesDraftCommand extends CommandRunner {
  constructor(private readonly draft: DraftNoteUseCase) {
    super();
  }

  async run(_passed: string[], options: DraftOptions): Promise<void> {
    const type = parseType(options.type);
    const title = options.title?.trim();
    if (!title) {
      // eslint-disable-next-line no-console
      console.error('Error: --title is required (a one-line note title).');
      process.exit(1);
    }
    const body = options.body === '@-' ? await readStdin() : options.body;

    try {
      const pending = this.draft.execute({
        title,
        type,
        scopeLevel: parseScope(options.scope),
        topics: options.topic,
        body,
      });
      if (options.silent) {
        // eslint-disable-next-line no-console
        console.log(`drafted ${pending.filename}`);
      } else {
        // eslint-disable-next-line no-console
        console.log(
          `Drafted ${pending.filename}\n  path: ${pending.path}\n  type: ${pending.note.frontmatter.note_type}\n  scope_level: ${pending.note.frontmatter.scope_level}\n  Run \`lore notes review\` to triage.`,
        );
      }
    } catch (err) {
      if (err instanceof NotesNoManifestError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  @Option({ flags: '--type <name>', description: `Note type (one of: ${NOTE_TYPES.join(', ')}). Default: decision.` })
  parseTypeOpt(val: string): string {
    return val;
  }
  @Option({ flags: '--scope <level>', description: 'Scope level (repo|project|product|global). Default: from manifest.' })
  parseScopeOpt(val: string): string {
    return val;
  }
  @Option({ flags: '--topic <slug...>', description: 'Add a topic tag. Repeatable.' })
  parseTopic(val: string, prev: string[] = []): string[] {
    return [...prev, val];
  }
  @Option({ flags: '--title <text>', description: 'Note title (one line, used in the H1 + filename slug).' })
  parseTitle(val: string): string {
    return val;
  }
  @Option({ flags: '--body <text>', description: 'Note body. Use "@-" to read from stdin. If omitted, the SPEC §9.6 template is used.' })
  parseBody(val: string): string {
    return val;
  }
  @Option({ flags: '--silent', description: 'Print only the filename on success (used by the agent for SMALL captures).' })
  parseSilent(): boolean {
    return true;
  }
}

function parseType(val: string | undefined): NoteType {
  const v = val ?? 'decision';
  if (!isNoteType(v)) {
    throw new Error(`Invalid --type "${v}". One of: ${NOTE_TYPES.join(', ')}.`);
  }
  return v;
}

function parseScope(val: string | undefined): ScopeLevel | undefined {
  if (!val) return undefined;
  if (val !== 'repo' && val !== 'project' && val !== 'product' && val !== 'global') {
    throw new Error(`Invalid --scope "${val}". One of: repo, project, product, global.`);
  }
  return val;
}

async function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
}
