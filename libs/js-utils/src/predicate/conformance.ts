import type { Predicate, PredicateRuleOf } from '@telperion/js-utils/predicate/predicate';
import type { PredicateCore } from '@telperion/js-utils/predicate/predicate-core';

/**
 * #### Predicate conformance
 *
 * What the built-in operators and groups must answer, as data: every backend of predicates (the JavaScript engine,
 * `PgPredicates` in `@telperion/node-utils/pg`, one of your own) runs these cases with the default options and must
 * give `expected` for each, so a predicate means the same wherever it runs. Records are JSON; a field a record lacks
 * is missing.
 *
 * * * *
 * Example:
 * ```typescript
 * import { PREDICATE_CONFORMANCE } from "@telperion/js-utils/predicate/conformance";
 *
 * it.each(PREDICATE_CONFORMANCE)('$name', ({ record, predicate, expected }) => {
 *   expect(myBackend.test(predicate, record)).toBe(expected);
 * });
 * ```
 * * * *
 */
export const PREDICATE_CONFORMANCE: readonly PredicateConformanceCase[] = [
  // eq / ne
  { name: 'eq: equal strings', record: { status: 'done' }, predicate: { field: 'status', op: 'eq', value: 'done' }, expected: true },
  { name: 'eq: case matters', record: { status: 'done' }, predicate: { field: 'status', op: 'eq', value: 'Done' }, expected: false },
  { name: 'eq: number and numeric string differ', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'eq', value: '3' }, expected: false },
  { name: 'eq: 3 and 3.0 are equal', record: { estimate: 3.0 }, predicate: { field: 'estimate', op: 'eq', value: 3 }, expected: true },
  { name: 'eq: lists item by item', record: { tags: ['a', 'b'] }, predicate: { field: 'tags', op: 'eq', value: ['a', 'b'] }, expected: true },
  { name: 'eq: lists in order', record: { tags: ['a', 'b'] }, predicate: { field: 'tags', op: 'eq', value: ['b', 'a'] }, expected: false },
  { name: 'eq: objects regardless of key order', record: { size: { w: 1, h: 2 } }, predicate: { field: 'size', op: 'eq', value: { h: 2, w: 1 } }, expected: true },
  { name: 'eq: booleans', record: { ready: true }, predicate: { field: 'ready', op: 'eq', value: true }, expected: true },
  { name: 'eq: a missing value is null', record: {}, predicate: { field: 'owner', op: 'eq', value: null }, expected: true },
  { name: 'eq: null equals null', record: { owner: null }, predicate: { field: 'owner', op: 'eq', value: null }, expected: true },
  { name: 'eq: a missing value is not a string', record: {}, predicate: { field: 'owner', op: 'eq', value: 'ann' }, expected: false },
  { name: 'ne: different strings', record: { status: 'done' }, predicate: { field: 'status', op: 'ne', value: 'open' }, expected: true },
  { name: 'ne: equal strings', record: { status: 'done' }, predicate: { field: 'status', op: 'ne', value: 'done' }, expected: false },
  { name: 'ne: a missing value is not a string', record: {}, predicate: { field: 'owner', op: 'ne', value: 'ann' }, expected: true },
  { name: 'ne: a missing value is null', record: {}, predicate: { field: 'owner', op: 'ne', value: null }, expected: false },

  // in / notIn
  { name: 'in: a single value', record: { status: 'done' }, predicate: { field: 'status', op: 'in', value: ['done', 'closed'] }, expected: true },
  { name: 'in: a single value not listed', record: { status: 'open' }, predicate: { field: 'status', op: 'in', value: ['done', 'closed'] }, expected: false },
  { name: 'in: any item of a list', record: { tags: ['a', 'b'] }, predicate: { field: 'tags', op: 'in', value: ['b', 'c'] }, expected: true },
  { name: 'in: no item of a list', record: { tags: ['a', 'b'] }, predicate: { field: 'tags', op: 'in', value: ['c'] }, expected: false },
  { name: 'in: numbers', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'in', value: [1, 3] }, expected: true },
  { name: 'in: types do not mix', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'in', value: ['3'] }, expected: false },
  { name: 'in: an empty list holds nothing', record: { status: 'done' }, predicate: { field: 'status', op: 'in', value: [] }, expected: false },
  { name: 'in: missing is never in', record: {}, predicate: { field: 'status', op: 'in', value: ['x'] }, expected: false },
  { name: 'in: null is never in', record: { status: null }, predicate: { field: 'status', op: 'in', value: [null] }, expected: false },
  { name: 'in: an empty string is never in', record: { status: '' }, predicate: { field: 'status', op: 'in', value: [''] }, expected: false },
  { name: 'in: an empty list is never in', record: { tags: [] }, predicate: { field: 'tags', op: 'in', value: ['a'] }, expected: false },
  { name: 'in: one level of list only', record: { tags: [['a']] }, predicate: { field: 'tags', op: 'in', value: ['a'] }, expected: false },
  { name: 'in: objects as JSON', record: { owner: { id: 1, kind: 'user' } }, predicate: { field: 'owner', op: 'in', value: [{ kind: 'user', id: 1 }] }, expected: true },
  { name: 'notIn: a single value not listed', record: { status: 'open' }, predicate: { field: 'status', op: 'notIn', value: ['done'] }, expected: true },
  { name: 'notIn: a single value listed', record: { status: 'done' }, predicate: { field: 'status', op: 'notIn', value: ['done'] }, expected: false },
  { name: 'notIn: no item of a list', record: { tags: ['a', 'b'] }, predicate: { field: 'tags', op: 'notIn', value: ['c'] }, expected: true },
  { name: 'notIn: an item of a list', record: { tags: ['a', 'b'] }, predicate: { field: 'tags', op: 'notIn', value: ['a'] }, expected: false },
  { name: 'notIn: missing passes', record: {}, predicate: { field: 'status', op: 'notIn', value: ['x'] }, expected: true },
  { name: 'notIn: null passes', record: { status: null }, predicate: { field: 'status', op: 'notIn', value: [null] }, expected: true },

  // gt / gte / lt / lte
  { name: 'gt: numbers', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'gt', value: 2 }, expected: true },
  { name: 'gt: equal numbers', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'gt', value: 3 }, expected: false },
  { name: 'gte: equal numbers', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'gte', value: 3 }, expected: true },
  { name: 'gte: decimals', record: { estimate: 2.5 }, predicate: { field: 'estimate', op: 'gte', value: 2.25 }, expected: true },
  { name: 'gte: negative numbers', record: { estimate: -2 }, predicate: { field: 'estimate', op: 'gte', value: -10 }, expected: true },
  { name: 'lt: numbers', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'lt', value: 10 }, expected: true },
  { name: 'lt: numbers, not text order', record: { estimate: 9 }, predicate: { field: 'estimate', op: 'lt', value: 10 }, expected: true },
  { name: 'lte: numbers', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'lte', value: 2 }, expected: false },
  { name: 'lte: ISO dates as strings', record: { due: '2026-12-09' }, predicate: { field: 'due', op: 'lte', value: '2026-12-31' }, expected: true },
  { name: 'gt: ISO dates as strings', record: { due: '2026-12-09' }, predicate: { field: 'due', op: 'gt', value: '2026-12-31' }, expected: false },
  { name: 'gt: strings by code unit, upper case first', record: { title: 'a' }, predicate: { field: 'title', op: 'gt', value: 'B' }, expected: true },
  { name: 'lt: a prefix is less', record: { title: 'ab' }, predicate: { field: 'title', op: 'lt', value: 'abc' }, expected: true },
  { name: 'gte: never across types', record: { estimate: 3 }, predicate: { field: 'estimate', op: 'gte', value: '1' }, expected: false },
  { name: 'lte: never across types', record: { due: '2026' }, predicate: { field: 'due', op: 'lte', value: 3000 }, expected: false },
  { name: 'lte: missing never compares', record: {}, predicate: { field: 'estimate', op: 'lte', value: 10 }, expected: false },
  { name: 'gte: null never compares', record: { estimate: null }, predicate: { field: 'estimate', op: 'gte', value: 0 }, expected: false },
  { name: 'gte: booleans never compare', record: { ready: true }, predicate: { field: 'ready', op: 'gte', value: 0 }, expected: false },
  { name: 'gte: lists never compare', record: { tags: [5] }, predicate: { field: 'tags', op: 'gte', value: 1 }, expected: false },

  // empty
  { name: 'empty: missing', record: {}, predicate: { field: 'owner', op: 'empty', value: true }, expected: true },
  { name: 'empty: null', record: { owner: null }, predicate: { field: 'owner', op: 'empty', value: true }, expected: true },
  { name: 'empty: an empty string', record: { owner: '' }, predicate: { field: 'owner', op: 'empty', value: true }, expected: true },
  { name: 'empty: an empty list', record: { tags: [] }, predicate: { field: 'tags', op: 'empty', value: true }, expected: true },
  { name: 'empty: a list', record: { tags: ['a'] }, predicate: { field: 'tags', op: 'empty', value: false }, expected: true },
  { name: 'empty: false is a value', record: { ready: false }, predicate: { field: 'ready', op: 'empty', value: false }, expected: true },
  { name: 'empty: zero is a value', record: { estimate: 0 }, predicate: { field: 'estimate', op: 'empty', value: true }, expected: false },
  { name: 'empty: a blank string is a value', record: { owner: ' ' }, predicate: { field: 'owner', op: 'empty', value: true }, expected: false },
  { name: 'empty: an empty object is a value', record: { size: {} }, predicate: { field: 'size', op: 'empty', value: true }, expected: false },

  // contains / startsWith
  { name: 'contains: a substring', record: { title: 'Fix the login' }, predicate: { field: 'title', op: 'contains', value: 'the' }, expected: true },
  { name: 'contains: case matters', record: { title: 'Fix the login' }, predicate: { field: 'title', op: 'contains', value: 'fix' }, expected: false },
  { name: 'contains: the empty string', record: { title: 'Fix' }, predicate: { field: 'title', op: 'contains', value: '' }, expected: true },
  { name: 'contains: like patterns are text', record: { title: 'Fix' }, predicate: { field: 'title', op: 'contains', value: '%' }, expected: false },
  { name: 'contains: only strings', record: { estimate: 123 }, predicate: { field: 'estimate', op: 'contains', value: '2' }, expected: false },
  { name: 'contains: not items of lists', record: { tags: ['urgent'] }, predicate: { field: 'tags', op: 'contains', value: 'urgent' }, expected: false },
  { name: 'contains: missing', record: {}, predicate: { field: 'title', op: 'contains', value: '' }, expected: false },
  { name: 'startsWith: a prefix', record: { title: 'Fix the login' }, predicate: { field: 'title', op: 'startsWith', value: 'Fix' }, expected: true },
  { name: 'startsWith: not a prefix', record: { title: 'Fix the login' }, predicate: { field: 'title', op: 'startsWith', value: 'the' }, expected: false },
  { name: 'startsWith: like patterns are text', record: { title: 'Fix' }, predicate: { field: 'title', op: 'startsWith', value: '_' }, expected: false },
  { name: 'startsWith: only strings', record: { estimate: 123 }, predicate: { field: 'estimate', op: 'startsWith', value: '1' }, expected: false },

  // fields
  { name: 'field: names with dots are plain keys', record: { 'a.b': 1, a: { b: 2 } }, predicate: { field: 'a.b', op: 'eq', value: 1 }, expected: true },
  { name: 'field: prototype keys are missing', record: {}, predicate: { field: 'constructor', op: 'empty', value: true }, expected: true },

  // groups
  { name: 'all: every clause holds', record: { status: 'done', estimate: 3 }, predicate: { all: [{ field: 'status', op: 'eq', value: 'done' }, { field: 'estimate', op: 'gte', value: 3 }] }, expected: true },
  { name: 'all: one clause fails', record: { status: 'done', estimate: 3 }, predicate: { all: [{ field: 'status', op: 'eq', value: 'done' }, { field: 'estimate', op: 'gt', value: 3 }] }, expected: false },
  { name: 'all: an empty list holds', record: {}, predicate: { all: [] }, expected: true },
  { name: 'any: one clause holds', record: { status: 'done', estimate: 3 }, predicate: { any: [{ field: 'status', op: 'eq', value: 'open' }, { field: 'estimate', op: 'gte', value: 3 }] }, expected: true },
  { name: 'any: no clause holds', record: { status: 'done', estimate: 3 }, predicate: { any: [{ field: 'status', op: 'eq', value: 'open' }, { field: 'estimate', op: 'gt', value: 3 }] }, expected: false },
  { name: 'any: an empty list fails', record: {}, predicate: { any: [] }, expected: false },
  { name: 'not: a rule that holds', record: { status: 'done' }, predicate: { not: { field: 'status', op: 'eq', value: 'done' } }, expected: false },
  { name: 'not: a comparison with a missing value', record: {}, predicate: { not: { field: 'estimate', op: 'gt', value: 3 } }, expected: true },
  { name: 'not: a group', record: {}, predicate: { not: { any: [] } }, expected: true },
  {
    name: 'nested groups',
    record: { status: 'done', ready: true, estimate: 3, tags: ['a'] },
    predicate: {
      any: [
        { field: 'status', op: 'in', value: ['closed'] },
        { all: [{ field: 'ready', op: 'eq', value: true }, { field: 'estimate', op: 'gte', value: 3 }, { not: { field: 'tags', op: 'empty', value: true } }] },
      ],
    },
    expected: true,
  },
];

/** One case of {@link PREDICATE_CONFORMANCE} */
export interface PredicateConformanceCase {
  readonly name: string;
  readonly record: Readonly<Record<string, unknown>>;
  readonly predicate: Predicate<PredicateRuleOf<Record<string, unknown>, typeof PredicateCore.OPS>>;
  readonly expected: boolean;
}
