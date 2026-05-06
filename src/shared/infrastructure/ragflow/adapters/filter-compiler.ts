import type { FilterClause, FilterOp, MetadataFilter } from '@/modules/search';
import { RagflowMetadataCondition, RagflowOperator } from '../types/conditions';

// Backend-neutral filter → RAGFlow `metadata_condition`. Pulled out of the
// adapter so the OP_MAP correctness can be unit-tested cheaply — getting an
// op string wrong would silently zero out results (SPEC §4.6 silent-failure
// footgun), so this mapping is load-bearing and worth a dedicated test.

export const OP_MAP: Record<FilterOp, RagflowOperator> = {
  eq: '=',
  ne: '!=',
  in: 'in',
  not_in: 'not in',
  contains: 'contains',
  not_contains: 'not contains',
  empty: 'empty',
  not_empty: 'not empty',
};

export function compileFilter(filter: MetadataFilter): RagflowMetadataCondition {
  return {
    logic: filter.logic,
    conditions: filter.clauses.map((c: FilterClause) => ({
      name: c.key,
      comparison_operator: OP_MAP[c.op],
      value: c.value,
    })),
  };
}
