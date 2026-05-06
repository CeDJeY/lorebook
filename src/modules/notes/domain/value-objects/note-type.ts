// SPEC §3.2 — note_type vocabulary (8 values).
export const NOTE_TYPES = [
  'decision',
  'gotcha',
  'convention',
  'open-question',
  'lesson',
  'experiment',
  'incident',
  'glossary',
] as const;

export type NoteType = (typeof NOTE_TYPES)[number];

export const isNoteType = (v: string): v is NoteType =>
  (NOTE_TYPES as readonly string[]).includes(v);
