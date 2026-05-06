import { Inject, Injectable } from '@nestjs/common';
import { PendingNote } from '../domain/entities/pending-note';
import {
  PENDING_NOTE_REPOSITORY,
  PendingNoteRepository,
} from '../domain/ports/pending-note.repository.port';

@Injectable()
export class ListPendingNotesUseCase {
  constructor(@Inject(PENDING_NOTE_REPOSITORY) private readonly pending: PendingNoteRepository) {}

  list(): PendingNote[] {
    return this.pending.list();
  }

  count(): number {
    return this.pending.count();
  }
}
