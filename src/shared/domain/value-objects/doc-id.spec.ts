import { DocId, InvalidDocIdError } from './doc-id';

describe('DocId', () => {
  describe('parse', () => {
    it('parses a well-formed id', () => {
      const id = DocId.parse('sport-wrench:abc123');
      expect(id.product).toBe('sport-wrench');
      expect(id.raw).toBe('abc123');
      expect(id.toString()).toBe('sport-wrench:abc123');
    });

    it.each([
      ['no separator', 'no-colons'],
      ['empty product', ':abc123'],
      ['empty raw', 'sport-wrench:'],
      ['empty input', ''],
      ['too many separators', 'a:b:c'],
    ])('rejects %s', (_label, input) => {
      expect(() => DocId.parse(input)).toThrow(InvalidDocIdError);
    });
  });

  describe('equals', () => {
    it('returns true for identical ids', () => {
      expect(new DocId('p', 'r').equals(new DocId('p', 'r'))).toBe(true);
    });
    it('returns false when product differs', () => {
      expect(new DocId('p1', 'r').equals(new DocId('p2', 'r'))).toBe(false);
    });
    it('returns false when raw differs', () => {
      expect(new DocId('p', 'r1').equals(new DocId('p', 'r2'))).toBe(false);
    });
  });
});
