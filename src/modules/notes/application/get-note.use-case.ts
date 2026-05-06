import { Injectable } from '@nestjs/common';
import { FetchUseCase } from '@/modules/search';
import { Note } from '../domain/entities/note-frontmatter';
import { parseNote } from '../domain/note-serializer';

export interface GetNoteResult {
  raw: string;          // full bytes downloaded
  note: Note | null;    // parsed if valid frontmatter; null for non-notes / malformed
}

@Injectable()
export class GetNoteUseCase {
  constructor(private readonly fetch: FetchUseCase) {}

  async execute(rawDocId: string): Promise<GetNoteResult> {
    const result = await this.fetch.execute(rawDocId);
    return { raw: result.contentBytes, note: parseNote(result.contentBytes, result.docId.toString()) };
  }
}
