import { ScopeLevel } from '@/shared/domain';
import { NoteStatus } from '../value-objects/note-status';
import { NoteType } from '../value-objects/note-type';

// Plain TS shape of what lands in the markdown frontmatter for a note.
// SPEC §9.6. `scope_level` drives which hierarchy fields are required.
export interface NoteFrontmatter {
  doc_type: 'note';
  note_type: NoteType;
  note_status: NoteStatus;
  scope_level: ScopeLevel;
  product: string;
  // Required when scope_level is repo or project.
  project?: string;
  // Required when scope_level is repo.
  repository?: string;
  topics?: string[];
  superseded_by?: string;
}

// Plain class for an in-memory note (frontmatter + body). Used by both pending
// and published notes. SPEC §3.2 / §9.6.
export class Note {
  constructor(
    public readonly title: string,
    public readonly frontmatter: NoteFrontmatter,
    public readonly body: string,
  ) {}
}
