// `metadata_condition` shape verified against RAGFlow v0.25.0 (2026-04-28).
// See SPEC §4.6 for the full rationale, including:
//   - field name is `comparison_operator`, NOT `op` (public docs are wrong)
//   - unknown operators silently return zero results, so we whitelist client-side

export const RAGFLOW_OPERATORS = [
  '=',
  '!=',
  'in',
  'not in',
  'contains',
  'not contains',
  'empty',
  'not empty',
] as const;

export type RagflowOperator = (typeof RAGFLOW_OPERATORS)[number];

export interface RagflowCondition {
  name: string;
  comparison_operator: RagflowOperator;
  value: string | string[];
}

export interface RagflowMetadataCondition {
  logic: 'and' | 'or';
  conditions: RagflowCondition[];
}

const OPERATOR_SET = new Set<string>(RAGFLOW_OPERATORS);

// Throws if any condition uses an operator string outside the verified whitelist.
// Run before sending a request — RAGFlow will silently swallow bad operators.
export function assertOperatorsValid(condition: RagflowMetadataCondition): void {
  for (const c of condition.conditions) {
    if (!OPERATOR_SET.has(c.comparison_operator)) {
      throw new Error(
        `Unknown RAGFlow operator "${c.comparison_operator}". Allowed: ${RAGFLOW_OPERATORS.join(', ')}.`,
      );
    }
  }
}
