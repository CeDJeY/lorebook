import matter from 'gray-matter';
import { Note, NoteFrontmatter } from './entities/note-frontmatter';
import { isNoteType } from './value-objects/note-type';

// SPEC §9.6 body template — soft style; structure is suggested, not enforced.
const BODY_TEMPLATE = (title: string) =>
  [
    `# ${title}`,
    '',
    '## What',
    '<1–3 sentences>',
    '',
    '## Why',
    '<reasoning, alternatives>',
    '',
    '## Implications',
    '<optional, omit if trivial>',
    '',
    '## Revision log',
    `- ${todayIso()} — Created`,
    '',
  ].join('\n');

export function defaultBody(title: string): string {
  return BODY_TEMPLATE(title);
}

export function serializeNote(note: Note): string {
  // gray-matter accepts an object front-matter map directly. Use a plain object
  // so YAML emission is predictable.
  return matter.stringify(note.body, note.frontmatter as unknown as object);
}

export function parseNote(raw: string, fallbackTitle: string): Note | null {
  let parsed: matter.GrayMatterFile<string>;
  try {
    parsed = matter(raw);
  } catch {
    return null;
  }
  const fm = parsed.data as Partial<NoteFrontmatter>;
  if (!fm || fm.doc_type !== 'note' || !fm.note_type || !isNoteType(fm.note_type)) return null;
  if (!fm.note_status || (fm.note_status !== 'active' && fm.note_status !== 'superseded')) return null;
  if (!fm.scope_level || !fm.product) return null;

  const body = parsed.content;
  const title = extractTitle(body) ?? fallbackTitle;
  return new Note(title, fm as NoteFrontmatter, body);
}

// First Markdown H1, or null. Note bodies SHOULD have one but it's not enforced.
function extractTitle(body: string): string | null {
  const match = /^#\s+(.+)$/m.exec(body);
  return match?.[1]?.trim() ?? null;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

// SPEC §9.5 — note__<YYYY-MM-DD>__<note_type>__<short-slug>.md
export function buildFilename(noteType: string, title: string, date: string): string {
  return `note__${date}__${noteType}__${slugify(title)}.md`;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'untitled';
}
