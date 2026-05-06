import type { MetadataFilter } from '@/modules/search';
import { OP_MAP, compileFilter } from './filter-compiler';

describe('compileFilter (neutral filter → RAGFlow metadata_condition)', () => {
  it('maps every FilterOp to the SPEC §4.6 verified RAGFlow string', () => {
    expect(OP_MAP).toEqual({
      eq: '=',
      ne: '!=',
      in: 'in',
      not_in: 'not in',
      contains: 'contains',
      not_contains: 'not contains',
      empty: 'empty',
      not_empty: 'not empty',
    });
  });

  it('passes top-level logic through unchanged', () => {
    const f: MetadataFilter = { logic: 'or', clauses: [{ key: 'a', op: 'eq', value: 'b' }] };
    expect(compileFilter(f).logic).toBe('or');
  });

  it('translates a multi-clause AND tier filter end-to-end', () => {
    const f: MetadataFilter = {
      logic: 'and',
      clauses: [
        { key: 'scope_level', op: 'eq', value: 'repo' },
        { key: 'product', op: 'eq', value: 'sport-wrench' },
        { key: 'project', op: 'eq', value: 'esw-2.0' },
        { key: 'repository', op: 'ne', value: 'esw-api' },
      ],
    };
    expect(compileFilter(f)).toEqual({
      logic: 'and',
      conditions: [
        { name: 'scope_level', comparison_operator: '=', value: 'repo' },
        { name: 'product', comparison_operator: '=', value: 'sport-wrench' },
        { name: 'project', comparison_operator: '=', value: 'esw-2.0' },
        { name: 'repository', comparison_operator: '!=', value: 'esw-api' },
      ],
    });
  });

  it('preserves array values for the in operator (used by tier 5 cousins)', () => {
    const f: MetadataFilter = {
      logic: 'and',
      clauses: [{ key: 'scope_level', op: 'in', value: ['repo', 'project'] }],
    };
    expect(compileFilter(f).conditions[0]).toEqual({
      name: 'scope_level',
      comparison_operator: 'in',
      value: ['repo', 'project'],
    });
  });
});
