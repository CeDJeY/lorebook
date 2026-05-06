// Backend-neutral metadata filter. The tier translator produces these; the
// search adapter (under shared/infrastructure/ragflow/) compiles them to the
// RAGFlow `metadata_condition` shape. This indirection keeps the search
// domain layer free of RAGFlow types — see SPEC §11.3.

export type FilterOp = 'eq' | 'ne' | 'in' | 'not_in' | 'contains' | 'not_contains' | 'empty' | 'not_empty';

export interface FilterClause {
  key: string;
  op: FilterOp;
  value: string | string[];
}

export interface MetadataFilter {
  logic: 'and' | 'or';
  clauses: FilterClause[];
}
