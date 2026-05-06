// SPEC §3.2 — note_status: lifecycle of a published note.
export const NOTE_STATUSES = ['active', 'superseded'] as const;

export type NoteStatus = (typeof NOTE_STATUSES)[number];
