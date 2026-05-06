import { Note, NoteFrontmatter } from './entities/note-frontmatter';
import { buildFilename, defaultBody, parseNote, serializeNote } from './note-serializer';

const VALID_FM: NoteFrontmatter = {
  doc_type: 'note',
  note_type: 'decision',
  note_status: 'active',
  scope_level: 'project',
  product: 'sport-wrench',
  project: 'esw-2.0',
  topics: ['auth', 'jwt'],
};

describe('note-serializer', () => {
  describe('buildFilename (SPEC §9.5)', () => {
    it('produces note__<date>__<type>__<slug>.md', () => {
      expect(buildFilename('decision', 'JWT over session-cookies', '2026-04-29')).toBe(
        'note__2026-04-29__decision__jwt-over-session-cookies.md',
      );
    });
    it('lowercases and slug-strips non-alphanumerics', () => {
      expect(buildFilename('gotcha', 'Rate limit on /login (CSRF token!)', '2026-04-29')).toBe(
        'note__2026-04-29__gotcha__rate-limit-on-login-csrf-token.md',
      );
    });
    it('truncates very long titles to 60 chars', () => {
      const long = 'x'.repeat(120);
      const out = buildFilename('decision', long, '2026-04-29');
      const slug = out.replace(/^note__\d{4}-\d{2}-\d{2}__decision__/, '').replace(/\.md$/, '');
      expect(slug.length).toBeLessThanOrEqual(60);
    });
    it('falls back to "untitled" for empty/punctuation-only titles', () => {
      expect(buildFilename('decision', '!!!', '2026-04-29')).toBe(
        'note__2026-04-29__decision__untitled.md',
      );
    });
  });

  describe('serializeNote / parseNote round-trip', () => {
    it('preserves frontmatter + body across one round trip', () => {
      const note = new Note(
        'JWT over session-cookies',
        VALID_FM,
        '# JWT over session-cookies\n\n## What\nUse JWTs.\n',
      );
      const serialized = serializeNote(note);
      const parsed = parseNote(serialized, 'fallback');
      expect(parsed).not.toBeNull();
      expect(parsed!.title).toBe('JWT over session-cookies'); // extracted from H1
      expect(parsed!.frontmatter.note_type).toBe('decision');
      expect(parsed!.frontmatter.topics).toEqual(['auth', 'jwt']);
      expect(parsed!.body).toContain('## What');
    });

    it('returns null when frontmatter is missing required keys', () => {
      const garbage = '---\nnote_type: decision\n---\n# body\n'; // no doc_type
      expect(parseNote(garbage, 'fb')).toBeNull();
    });

    it('returns null when note_type is unknown (silent-failure guard)', () => {
      const bad =
        '---\ndoc_type: note\nnote_type: cool-thought\nnote_status: active\nscope_level: project\nproduct: x\n---\n# b';
      expect(parseNote(bad, 'fb')).toBeNull();
    });

    it('returns null when doc_type is not "note"', () => {
      const bad =
        '---\ndoc_type: spec\nnote_type: decision\nnote_status: active\nscope_level: project\nproduct: x\n---\n# b';
      expect(parseNote(bad, 'fb')).toBeNull();
    });

    it('falls back to fallbackTitle when body has no H1', () => {
      const note = new Note('Anything', VALID_FM, 'No heading just text');
      const out = parseNote(serializeNote(note), 'fallback-title');
      expect(out?.title).toBe('fallback-title');
    });
  });

  describe('defaultBody', () => {
    it("contains the SPEC §9.6 section headers", () => {
      const body = defaultBody('Some title');
      expect(body).toContain('# Some title');
      expect(body).toContain('## What');
      expect(body).toContain('## Why');
      expect(body).toContain('## Implications');
      expect(body).toContain('## Revision log');
    });
  });
});
