import * as fs from 'node:fs';
import * as path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Note } from '../domain/entities/note-frontmatter';
import { PendingNote } from '../domain/entities/pending-note';
import {
  buildFilename,
  parseNote,
  serializeNote,
  todayIso,
} from '../domain/note-serializer';
import { PendingNoteRepository } from '../domain/ports/pending-note.repository.port';

interface IndexEntry {
  filename: string;
  title: string;
  type: string;
  scope_level: string;
  created_at: string;
}

@Injectable()
export class FilesystemPendingNoteRepository implements PendingNoteRepository {
  private readonly dir = path.resolve(process.cwd(), '.lorebook', 'notes', 'pending');
  private readonly indexFile = path.join(this.dir, 'pending.index.json');

  pendingDir(): string {
    return this.dir;
  }

  create(note: Note): PendingNote {
    fs.mkdirSync(this.dir, { recursive: true });
    const date = todayIso();
    const baseName = buildFilename(note.frontmatter.note_type, note.title, date);
    const filename = this.uniqueFilename(baseName);
    const filePath = path.join(this.dir, filename);

    fs.writeFileSync(filePath, serializeNote(note), 'utf8');

    const createdAt = new Date().toISOString();
    this.upsertIndex({
      filename,
      title: note.title,
      type: note.frontmatter.note_type,
      scope_level: note.frontmatter.scope_level,
      created_at: createdAt,
    });

    return new PendingNote(note, filename, filePath, createdAt);
  }

  list(): PendingNote[] {
    if (!fs.existsSync(this.dir)) return [];
    const index = this.readIndex();
    const out: PendingNote[] = [];
    for (const entry of index) {
      const note = this.read(entry.filename);
      if (note) out.push(note);
    }
    return out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  count(): number {
    if (!fs.existsSync(this.dir)) return 0;
    return this.readIndex().length;
  }

  read(filename: string): PendingNote | null {
    const filePath = path.join(this.dir, filename);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const note = parseNote(raw, filename);
    if (!note) return null;
    const entry = this.readIndex().find((e) => e.filename === filename);
    return new PendingNote(note, filename, filePath, entry?.created_at ?? '');
  }

  remove(filename: string): void {
    const filePath = path.join(this.dir, filename);
    if (fs.existsSync(filePath)) fs.rmSync(filePath);
    const index = this.readIndex().filter((e) => e.filename !== filename);
    this.writeIndex(index);
  }

  // Avoid clobbering an existing note with the same slug — append `-2`, `-3`, …
  private uniqueFilename(base: string): string {
    if (!fs.existsSync(path.join(this.dir, base))) return base;
    const dot = base.lastIndexOf('.');
    const stem = dot === -1 ? base : base.slice(0, dot);
    const ext = dot === -1 ? '' : base.slice(dot);
    let n = 2;
    // Bounded loop — slug overflow is a user error, not a runtime concern.
    while (n < 100) {
      const candidate = `${stem}-${n}${ext}`;
      if (!fs.existsSync(path.join(this.dir, candidate))) return candidate;
      n += 1;
    }
    throw new Error(`Could not pick a unique filename for "${base}" after 100 attempts.`);
  }

  private readIndex(): IndexEntry[] {
    if (!fs.existsSync(this.indexFile)) return [];
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.indexFile, 'utf8'));
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isIndexEntry);
    } catch {
      return [];
    }
  }

  private writeIndex(entries: IndexEntry[]): void {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.indexFile, `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
  }

  private upsertIndex(entry: IndexEntry): void {
    const index = this.readIndex();
    const without = index.filter((e) => e.filename !== entry.filename);
    without.push(entry);
    this.writeIndex(without);
  }
}

function isIndexEntry(value: unknown): value is IndexEntry {
  if (!value || typeof value !== 'object') return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.filename === 'string' &&
    typeof e.title === 'string' &&
    typeof e.type === 'string' &&
    typeof e.scope_level === 'string' &&
    typeof e.created_at === 'string'
  );
}
