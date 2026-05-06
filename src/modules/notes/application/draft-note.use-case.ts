import { Inject, Injectable } from '@nestjs/common';
import { MANIFEST_READER, ManifestReader } from '@/shared/contracts';
import { ScopeLevel } from '@/shared/domain';
import { Note, NoteFrontmatter } from '../domain/entities/note-frontmatter';
import { PendingNote } from '../domain/entities/pending-note';
import { defaultBody } from '../domain/note-serializer';
import {
  PENDING_NOTE_REPOSITORY,
  PendingNoteRepository,
} from '../domain/ports/pending-note.repository.port';
import { NoteType } from '../domain/value-objects/note-type';

export interface DraftInput {
  title: string;
  type: NoteType;
  scopeLevel?: ScopeLevel;       // defaults to manifest's default_scope or 'project'
  topics?: string[];
  body?: string;                 // raw markdown body; uses template if omitted
}

export class NotesNoManifestError extends Error {
  constructor(path: string) {
    super(`No manifest found at ${path}. Run \`lore init\` before drafting notes.`);
    this.name = 'NotesNoManifestError';
  }
}

@Injectable()
export class DraftNoteUseCase {
  constructor(
    @Inject(MANIFEST_READER) private readonly manifest: ManifestReader,
    @Inject(PENDING_NOTE_REPOSITORY) private readonly pending: PendingNoteRepository,
  ) {}

  execute(input: DraftInput): PendingNote {
    const m = this.manifest.readData();
    if (!m) throw new NotesNoManifestError(this.manifest.path());

    const scopeLevel = input.scopeLevel ?? defaultScope(m.defaultScope);
    const fm: NoteFrontmatter = {
      doc_type: 'note',
      note_type: input.type,
      note_status: 'active',
      scope_level: scopeLevel,
      product: m.self.product,
      ...(scopeLevel !== 'product' && scopeLevel !== 'global' ? { project: m.self.project } : {}),
      ...(scopeLevel === 'repo' ? { repository: m.self.repository } : {}),
      ...(input.topics && input.topics.length > 0 ? { topics: input.topics } : {}),
    };
    const note = new Note(input.title, fm, input.body ?? defaultBody(input.title));
    return this.pending.create(note);
  }
}

// Manifest's default_scope is one of repo|project|product|global. For notes
// where the user didn't pick, prefer 'project' (broadest useful default; SPEC §9
// examples use project-scope for most notes).
function defaultScope(manifestDefault: ScopeLevel): ScopeLevel {
  if (manifestDefault === 'repo') return 'project';
  return manifestDefault;
}
