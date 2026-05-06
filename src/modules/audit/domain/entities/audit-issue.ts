// One row of `lore audit` output. The kind enum is intentionally narrow for v1 —
// only checks SPEC §3.1 / §2.3 required-field presence. Enum-membership and
// value-validity checks land when a corpus exists to inform them (v0.2).
export type AuditIssueKind =
  | 'missing-scope-level'
  | 'invalid-scope-level'
  | 'missing-required-field'
  | 'no-metadata-set';

export class AuditIssue {
  constructor(
    public readonly kind: AuditIssueKind,
    public readonly docId: string,    // user-facing form: <product-slug>:<raw>
    public readonly docName: string,
    public readonly detail: string,
  ) {}
}
