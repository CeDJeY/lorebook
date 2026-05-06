import { DomainError } from '../domain-error';

export class InvalidDocIdError extends DomainError {
  readonly code = 'INVALID_DOC_ID';

  constructor(value: string) {
    super(
      `Invalid document id: "${value}". Expected format "<product-slug>:<doc_id>". ` +
        'Use the product slug (not the raw RAGFlow dataset id).',
    );
  }
}

/**
 * Composite document identifier exposed to the user as
 * `<product-slug>:<doc_id>`. The product slug resolves to a backend dataset
 * id via the cached datasets list before any backend call.
 *
 * Plain class with `public readonly` fields — no `ValueObject<T>` base.
 *
 * See SPEC §7.
 */
export class DocId {
  constructor(
    public readonly product: string,
    public readonly raw: string,
  ) {
    if (!product || !raw) throw new InvalidDocIdError(`${product}:${raw}`);
  }

  toString(): string {
    return `${this.product}:${this.raw}`;
  }

  equals(other: DocId): boolean {
    return this.product === other.product && this.raw === other.raw;
  }

  static parse(value: string): DocId {
    const parts = value.split(':');
    if (parts.length !== 2) throw new InvalidDocIdError(value);
    const [product, raw] = parts;
    if (!product || !raw) throw new InvalidDocIdError(value);
    return new DocId(product, raw);
  }
}
