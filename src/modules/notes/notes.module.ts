import { Module } from '@nestjs/common';
import { SEARCH_SERVICE, SearchModule } from '@/modules/search';
import { PRODUCT_CATALOG_READER } from '@/shared/contracts';
import {
  RagflowModule,
  RagflowProductCatalogRepository,
  RagflowPublishedNoteRepository,
  RagflowSearchService,
} from '@/shared/infrastructure';
import { DeleteNoteUseCase } from './application/delete-note.use-case';
import { DraftNoteUseCase } from './application/draft-note.use-case';
import { GetNoteUseCase } from './application/get-note.use-case';
import { ListPendingNotesUseCase } from './application/list-pending.use-case';
import { ReviewPendingUseCase } from './application/review-pending.use-case';
import { SearchNotesUseCase } from './application/search-notes.use-case';
import { SupersedeNoteUseCase } from './application/supersede-note.use-case';
import { PENDING_NOTE_REPOSITORY } from './domain/ports/pending-note.repository.port';
import { PUBLISHED_NOTE_REPOSITORY } from './domain/ports/published-note.repository.port';
import { FilesystemPendingNoteRepository } from './infrastructure/filesystem-pending-note.repository';
import { NotesDeleteCommand } from './presentation/commands/notes-delete.command';
import { NotesDraftCommand } from './presentation/commands/notes-draft.command';
import { NotesGetCommand } from './presentation/commands/notes-get.command';
import { NotesPendingCommand } from './presentation/commands/notes-pending.command';
import { NotesReviewCommand } from './presentation/commands/notes-review.command';
import { NotesSearchCommand } from './presentation/commands/notes-search.command';
import { NotesSupersedeCommand } from './presentation/commands/notes-supersede.command';
import { NotesUpdateCommand } from './presentation/commands/notes-update.command';
import { NotesCommand } from './presentation/commands/notes.command';

// Owns:
//   - `lore notes draft|pending|review|search|get|update|supersede|delete` (SPEC §9).
//
// Imports `SearchModule` for read-side reuse: `lore notes search` and
// `lore notes get` go through the existing `SEARCH_SERVICE` and `FetchUseCase`
// rather than reimplementing retrieval. This is the one place where Lorebook
// allows direct cross-module use-case injection — it's a one-way READ
// dependency (notes → search), not state coupling. If a second case appears,
// formalize via a port in @/shared/contracts.
@Module({
  imports: [RagflowModule, SearchModule],
  providers: [
    DraftNoteUseCase,
    ListPendingNotesUseCase,
    ReviewPendingUseCase,
    SearchNotesUseCase,
    GetNoteUseCase,
    SupersedeNoteUseCase,
    DeleteNoteUseCase,
    FilesystemPendingNoteRepository,
    { provide: PENDING_NOTE_REPOSITORY, useExisting: FilesystemPendingNoteRepository },
    { provide: PUBLISHED_NOTE_REPOSITORY, useExisting: RagflowPublishedNoteRepository },
    { provide: PRODUCT_CATALOG_READER, useExisting: RagflowProductCatalogRepository },
    { provide: SEARCH_SERVICE, useExisting: RagflowSearchService },
    NotesCommand,
    NotesDraftCommand,
    NotesPendingCommand,
    NotesReviewCommand,
    NotesSearchCommand,
    NotesGetCommand,
    NotesUpdateCommand,
    NotesSupersedeCommand,
    NotesDeleteCommand,
  ],
  exports: [ListPendingNotesUseCase],
})
export class NotesModule {}
