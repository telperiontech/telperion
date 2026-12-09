import { PREDICATE_CONFORMANCE } from '@telperion/js-utils/predicate/conformance';
import type { Predicate, PredicateRule, PredicateRuleOf } from '@telperion/js-utils/predicate/predicate';
import type { PredicateOperator } from '@telperion/js-utils/predicate/predicate-operator';
import { Predicates } from '@telperion/js-utils/predicate/predicates';

describe('Predicates', () => {
  describe('conformance', () => {
    const engine = new Predicates();

    it.each(PREDICATE_CONFORMANCE)('$name', ({ record, predicate, expected }) => {
      expect(engine.test(predicate, record)).toBe(expected);
    });

    it('should only hold valid predicates', () => {
      expect(PREDICATE_CONFORMANCE.flatMap(({ predicate }) => engine.check(predicate).problems)).toEqual([]);
    });
  });

  describe('options', () => {
    const checked: PredicateOperator<boolean> = { test: (value, arg) => (value === true) === arg, arg: (arg): arg is boolean => typeof arg === 'boolean' };
    const engine = new Predicates({ ops: { ...Predicates.CORE, checked }, empty: value => value === false || Predicates.empty(value) });

    it('should run operators of its own', () => {
      expect(engine.test({ field: 'ready', op: 'checked', value: true }, { ready: true })).toBe(true);
      expect(engine.test({ field: 'missing', op: 'checked', value: false }, {})).toBe(true);
      expect(engine.ops).toContain('checked');
    });

    it('should share its emptiness with the operators', () => {
      expect(engine.test({ field: 'ready', op: 'empty', value: true }, { ready: false })).toBe(true);
      expect(engine.test({ field: 'ready', op: 'in', value: [false] }, { ready: false })).toBe(false);
      expect(engine.empty(false)).toBe(true);
    });

    it('should read nested values with a path', () => {
      const nested = new Predicates({ resolve: Predicates.path() });
      const record = { owner: { name: 'ann', teams: [{ id: 't1' }] } };

      expect(nested.test({ field: 'owner.name', op: 'eq', value: 'ann' }, record)).toBe(true);
      expect(nested.test({ field: 'owner.teams.0.id', op: 'eq', value: 't1' }, record)).toBe(true);
      expect(nested.test({ field: 'owner.missing.deeper', op: 'empty', value: true }, record)).toBe(true);
      expect(nested.test({ field: 'owner.__proto__', op: 'empty', value: true }, record)).toBe(true);
      expect(new Predicates({ resolve: Predicates.path('/') }).test({ field: 'owner/name', op: 'eq', value: 'ann' }, record)).toBe(true);
    });

    it('should match patterns when regex is registered', () => {
      const patterns = new Predicates({ ops: { ...Predicates.CORE, regex: Predicates.REGEX } });

      expect(patterns.test({ field: 'code', op: 'regex', value: '^[A-Z]{2}-\\d+$' }, { code: 'AB-12' })).toBe(true);
      expect(patterns.test({ field: 'code', op: 'regex', value: '^\\d+$' }, { code: 12 })).toBe(false);
      expect(patterns.check({ field: 'code', op: 'regex', value: '(' }).problems).toEqual([expect.objectContaining({ code: 'arg' })]);
      expect(new Predicates().check({ field: 'code', op: 'regex', value: 'a' }).problems).toEqual([expect.objectContaining({ code: 'op' })]);
    });

    it('should throw on an operator it does not have', () => {
      expect(() => new Predicates().test({ field: 'a', op: 'toString', value: 1 } as PredicateRule as never, {})).toThrow(TypeError);
    });
  });

  describe('static', () => {
    const predicate: Predicate = {
      any: [
        { field: 'status', op: 'in', value: ['closed'] },
        { all: [{ field: 'ready', op: 'eq', value: true }, { not: { field: 'status', op: 'eq', value: 'open' } }] },
      ],
    };

    it('should fold a predicate', () => {
      const words = Predicates.fold(predicate, {
        all: parts => `(${parts.join(' and ')})`,
        any: parts => `(${parts.join(' or ')})`,
        not: part => `not ${part}`,
        rule: ({ field, op, value }) => `${field} ${op} ${JSON.stringify(value)}`,
      });

      expect(words).toBe('(status in ["closed"] or (ready eq true and not status eq "open"))');
    });

    it('should list rules and fields', () => {
      expect(Predicates.rules(predicate).map(rule => rule.op)).toEqual(['in', 'eq', 'eq']);
      expect(Predicates.fields(predicate)).toEqual(['status', 'ready']);
    });

    it('should map rules', () => {
      const renamed = Predicates.map(predicate, rule => ({ ...rule, field: rule.field.toUpperCase() }));

      expect(Predicates.fields(renamed)).toEqual(['STATUS', 'READY']);
      expect(Predicates.map({ all: [{ field: 'a', op: 'eq', value: 1 }] }, rule => ({ not: rule }))).toEqual({ all: [{ not: { field: 'a', op: 'eq', value: 1 } }] });
    });

    it('should not mutate the predicate', () => {
      const copy = structuredClone(predicate);

      Predicates.map(predicate, rule => ({ ...rule, field: 'x' }));
      expect(predicate).toEqual(copy);
    });
  });

  describe('check', () => {
    const engine = new Predicates();

    it('should accept a valid predicate as it is', () => {
      const input = { all: [{ field: 'status', op: 'in', value: ['done'] }] };

      expect(engine.check(input)).toEqual({ predicate: input, problems: [] });
    });

    it.each([
      ['a string', 'all', []],
      ['a list', [], []],
      ['two groups', { all: [], any: [] }, []],
      ['a group with a rule key', { all: [], field: 'a' }, []],
      ['a rule with an extra key', { field: 'a', op: 'eq', value: 1, note: 'x' }, []],
      ['a rule without a value', { field: 'a', op: 'eq' }, []],
      ['a numeric field', { field: 1, op: 'eq', value: 1 }, ['field']],
      ['a group without a list', { any: {} }, ['any']],
      ['a class instance', new (class { all = []; })(), []],
    ])('should report the shape of %s', (_, input, path) => {
      expect(engine.check(input)).toEqual({ predicate: null, problems: [expect.objectContaining({ code: 'shape', path })] });
    });

    it('should report problems at their path, one per rule', () => {
      const { problems } = engine.check({ all: [{ field: 'a', op: 'eq', value: 1 }, { not: { field: 'b', op: 'nope', value: 1 } }, { field: 'c', op: 'gte', value: true }] });

      expect(problems).toEqual([
        expect.objectContaining({ code: 'op', path: ['all', 1, 'not', 'op'] }),
        expect.objectContaining({ code: 'arg', path: ['all', 2, 'value'] }),
      ]);
    });

    it.each([
      ['undefined', undefined],
      ['a date', new Date(0)],
      ['NaN', [Number.NaN]],
      ['a list with a hole', [1, , 3]],
      ['a function', [() => 1]],
      ['a map', new Map()],
    ])('should refuse %s as an argument', (_, value) => {
      expect(engine.check({ field: 'a', op: 'eq', value }).problems).toEqual([expect.objectContaining({ code: 'arg', path: ['value'] })]);
    });

    it('should check the arguments of each operator', () => {
      const problems = (op: string, value: unknown) => engine.check({ field: 'a', op, value }).problems.map(problem => problem.code);

      expect(problems('in', 'x')).toEqual(['arg']);
      expect(problems('gt', [1])).toEqual(['arg']);
      expect(problems('empty', 'yes')).toEqual(['arg']);
      expect(problems('contains', 1)).toEqual(['arg']);
      expect(problems('eq', { any: 'json' })).toEqual([]);
    });

    describe('policy', () => {
      const fields: Record<string, Predicates.Allowed> = {
        status: { ops: ['in', 'notIn'], arg: (_, arg) => (arg as unknown[]).every(id => ['open', 'done'].includes(id as string)) || 'Unknown status' },
        estimate: { ops: ['gte', 'lte'] },
      };
      const policy: Predicates.Policy = { allows: field => fields[field], groups: ['all', 'any'], minDepth: 1, maxDepth: 1, minRules: 1, maxRules: 2 };
      const codes = (input: unknown) => engine.check(input, policy).problems.map(({ code, message }) => `${code}: ${message}`);

      it('should accept what it allows', () => {
        expect(codes({ any: [{ field: 'status', op: 'in', value: ['open'] }, { field: 'estimate', op: 'gte', value: 3 }] })).toEqual([]);
      });

      it('should report fields, operators and arguments it does not allow', () => {
        expect(codes({ all: [{ field: 'title', op: 'eq', value: 'x' }] })).toEqual(['field: Unknown field title']);
        expect(codes({ all: [{ field: 'estimate', op: 'eq', value: 3 }] })).toEqual(['op: estimate does not take eq']);
        expect(codes({ all: [{ field: 'status', op: 'in', value: ['gone'] }] })).toEqual(['arg: Unknown status']);
      });

      it('should report groups, depth and size', () => {
        expect(codes({ not: { all: [] } })).toEqual(['group: not groups are not allowed', 'depth: Groups nest at most 1 deep', 'size: At least 1 rule(s)']);
        expect(codes({ field: 'estimate', op: 'gte', value: 3 })).toEqual(['depth: Rules sit inside at least 1 group(s)']);
        expect(codes({ all: [{ any: [{ field: 'estimate', op: 'gte', value: 3 }] }] })).toEqual(['depth: Groups nest at most 1 deep']);
        expect(codes({ all: [1, 2, 3].map(value => ({ field: 'estimate', op: 'gte', value })) })).toEqual(['size: At most 2 rule(s)']);
      });
    });
  });

  describe('schema', () => {
    const schema = new Predicates().schema({ maxRules: 1 });

    it('should validate as Standard Schema v1', () => {
      const valid = { field: 'a', op: 'eq', value: 1 };

      expect(schema['~standard']).toEqual(expect.objectContaining({ version: 1, vendor: 'telperion' }));
      expect(schema['~standard'].validate(valid)).toEqual({ value: valid });
      expect(schema['~standard'].validate({ all: [valid, valid] })).toEqual({ issues: [{ message: 'At most 1 rule(s)', path: [] }] });
    });
  });

  describe('types', () => {
    type Task = { status: 'open' | 'done'; estimate: number; tags: string[]; ready: boolean };

    const tasks = new Predicates<Task>();
    const task: Task = { status: 'open', estimate: 3, tags: ['a'], ready: false };

    it('should type rules by field and operator', () => {
      const rules: PredicateRuleOf<Task, typeof Predicates.CORE>[] = [
        { field: 'status', op: 'eq', value: 'done' },
        { field: 'tags', op: 'in', value: ['a'] },
        { field: 'estimate', op: 'gte', value: 3 },
        { field: 'tags', op: 'empty', value: false },
        // @ts-expect-error in takes a list of the field's items
        { field: 'estimate', op: 'in', value: 'x' },
        // @ts-expect-error gt does not apply to booleans
        { field: 'ready', op: 'gt', value: true },
        // @ts-expect-error contains applies to strings only
        { field: 'estimate', op: 'contains', value: '3' },
        // @ts-expect-error status takes its own values
        { field: 'status', op: 'eq', value: 'closed' },
        // @ts-expect-error no such field
        { field: 'title', op: 'eq', value: 'x' },
      ];

      expect(tasks.test({ any: rules.slice(0, 4) }, task)).toBe(true);
    });
  });
});
