import {
  RAGFLOW_OPERATORS,
  RagflowMetadataCondition,
  assertOperatorsValid,
} from './conditions';

describe('assertOperatorsValid', () => {
  // SPEC §4.6 silent-failure footgun: RAGFlow accepts anything as comparison_operator
  // and silently returns zero results for typos. This guard MUST reject anything
  // outside the verified whitelist before the request leaves the client.

  it('accepts every operator in the whitelist', () => {
    for (const op of RAGFLOW_OPERATORS) {
      const cond: RagflowMetadataCondition = {
        logic: 'and',
        conditions: [{ name: 'k', comparison_operator: op, value: '' }],
      };
      expect(() => assertOperatorsValid(cond)).not.toThrow();
    }
  });

  it.each(['eq', '==', 'like', 'is empty', 'is not empty', 'EQ', ''])(
    'rejects unknown operator %p',
    (op) => {
      const cond = {
        logic: 'and',
        conditions: [{ name: 'k', comparison_operator: op, value: 'v' }],
      } as unknown as RagflowMetadataCondition;
      expect(() => assertOperatorsValid(cond)).toThrow(/Unknown RAGFlow operator/);
    },
  );

  it('reports the bad operator on the first violation', () => {
    const cond = {
      logic: 'and',
      conditions: [
        { name: 'k1', comparison_operator: '=', value: 'v' },
        { name: 'k2', comparison_operator: 'eq', value: 'v' },
      ],
    } as unknown as RagflowMetadataCondition;
    expect(() => assertOperatorsValid(cond)).toThrow(/eq/);
  });

  it('whitelist matches SPEC §4.6 exactly', () => {
    expect([...RAGFLOW_OPERATORS]).toEqual([
      '=',
      '!=',
      'in',
      'not in',
      'contains',
      'not contains',
      'empty',
      'not empty',
    ]);
  });
});
