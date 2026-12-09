import { PREDICATE_GROUPS, type PredicateGroupKind } from '@telperion/js-utils/predicate/predicate';
import type { PredicateOperator } from '@telperion/js-utils/predicate/predicate-operator';
import type { Predicates } from '@telperion/js-utils/predicate/predicates';

/**
 * The validation behind `Predicates.check`: the input is read as a tree of nodes, and each node is checked on its own
 * against the engine's operators and the caller's policy
 */
export class PredicateCheck {
  readonly #policy: Required<Predicates.Policy>;

  constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see PredicateOperators
    private readonly ops: ReadonlyMap<string, PredicateOperator<any>>,
    policy: Predicates.Policy,
  ) {
    this.#policy = { allows: PredicateCheck.#everything, groups: PREDICATE_GROUPS, minDepth: 0, maxDepth: Infinity, minRules: 0, maxRules: Infinity, ...policy };
  }

  /** What is wrong with the input, empty when it is a valid predicate */
  problems(input: unknown): Predicates.Problem[] {
    const nodes = PredicateCheck.#nodes(input, [], 0);

    return [...nodes.flatMap(node => this.#node(node)), ...this.#size(nodes.filter(node => node.kind === 'rule').length)];
  }

  /** The first problem of a node, if any */
  #node(node: PredicateCheck.Node): Predicates.Problem[] {
    const checks: Record<PredicateCheck.Node['kind'], () => PredicateCheck.Check[]> = {
      invalid: () => [[() => true, 'shape', [], () => 'A predicate is a rule { field, op, value } or a group with one of all, any or not']],
      all: () => this.#group(node),
      any: () => this.#group(node),
      not: () => this.#group(node),
      rule: () => this.#rule(node),
    };

    return checks[node.kind]()
      .filter(([fails]) => fails())
      .slice(0, 1)
      .map(([, code, path, message]) => ({ code, path: [...node.path, ...path], message: message() }));
  }

  #group({ kind, value, depth }: PredicateCheck.Node): PredicateCheck.Check[] {
    const { groups, maxDepth } = this.#policy;

    return [
      [() => !groups.includes(kind as PredicateGroupKind), 'group', [], () => `${kind} groups are not allowed`],
      [() => kind !== 'not' && !Array.isArray(PredicateCheck.#record(value)[kind]), 'shape', [kind], () => `${kind} takes a list of predicates`],
      [() => depth >= maxDepth, 'depth', [], () => `Groups nest at most ${maxDepth} deep`],
    ];
  }

  #rule({ value, depth }: PredicateCheck.Node): PredicateCheck.Check[] {
    const { field, op, value: arg } = PredicateCheck.#record(value);
    const { allows, minDepth } = this.#policy;
    const allowed = () => allows(field as string);
    const verdict = () => allowed()?.arg?.(op as string, arg) ?? true;

    return [
      [() => Object.keys(PredicateCheck.#record(value)).sort().join() !== 'field,op,value', 'shape', [], () => 'A rule is { field, op, value }'],
      [() => typeof field !== 'string', 'shape', ['field'], () => 'A rule names its field as a string'],
      [() => typeof op !== 'string', 'shape', ['op'], () => 'A rule names its operator as a string'],
      [() => depth < minDepth, 'depth', [], () => `Rules sit inside at least ${minDepth} group(s)`],
      [() => !allowed(), 'field', ['field'], () => `Unknown field ${String(field)}`],
      [() => !this.ops.has(op as string) || !(allowed()?.ops ?? [op]).includes(op as string), 'op', ['op'], () => `${String(field)} does not take ${String(op)}`],
      [() => !PredicateCheck.#json(arg), 'arg', ['value'], () => 'The value is JSON: null, a boolean, a finite number, a string, or lists and plain objects of these'],
      [() => !this.ops.get(op as string)?.arg(arg), 'arg', ['value'], () => `${String(op)} does not take this value`],
      [() => verdict() !== true, 'arg', ['value'], () => [verdict()].find(message => typeof message === 'string') ?? `${String(field)} ${String(op)} does not take this value`],
    ];
  }

  #size(rules: number): Predicates.Problem[] {
    const { minRules, maxRules } = this.#policy;

    return [
      { fails: rules < minRules, message: `At least ${minRules} rule(s)` },
      { fails: rules > maxRules, message: `At most ${maxRules} rule(s)` },
    ]
      .filter(({ fails }) => fails)
      .map(({ message }) => ({ code: 'size', path: [], message }));
  }

  /** The node at `path` and every node under it, in order */
  static #nodes(value: unknown, path: Predicates.Path, depth: number): PredicateCheck.Node[] {
    const kind = PredicateCheck.#kind(value);
    const record = PredicateCheck.#record(value);
    const children: Record<PredicateCheck.Node['kind'], () => [Predicates.Path, unknown][]> = {
      all: () => PredicateCheck.#list(record['all']).map((child, index) => [['all', index], child]),
      any: () => PredicateCheck.#list(record['any']).map((child, index) => [['any', index], child]),
      not: () => [[['not'], record['not']]],
      rule: () => [],
      invalid: () => [],
    };

    return [{ kind, value, path, depth }, ...children[kind]().flatMap(([key, child]) => PredicateCheck.#nodes(child, [...path, ...key], depth + 1))];
  }

  /** A group when the input holds exactly one group key and nothing else, a rule when it holds none */
  static #kind(value: unknown): PredicateCheck.Node['kind'] {
    const keys = Object.keys(PredicateCheck.#record(value));
    const [group, ...more] = PREDICATE_GROUPS.filter(key => keys.includes(key));
    const kinds: [holds: boolean, kind: PredicateCheck.Node['kind'] | undefined][] = [
      [!PredicateCheck.#plain(value), 'invalid'],
      [group === undefined, 'rule'],
      [more.length === 0 && keys.length === 1, group],
    ];

    return kinds.find(([holds]) => holds)?.[1] ?? 'invalid';
  }

  /** The own keys of a plain object; an empty record for anything else */
  static #record(value: unknown): Readonly<Record<string, unknown>> {
    return PredicateCheck.#plain(value) ? value : {};
  }

  static #list(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
  }

  static #plain(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value));
  }

  /** Whether a value survives `JSON.stringify` and `JSON.parse` unchanged */
  static #json(value: unknown): boolean {
    return (
      value === null ||
      ['boolean', 'string'].includes(typeof value) ||
      (typeof value === 'number' && Number.isFinite(value)) ||
      (Array.isArray(value) && Array.from(value).every(item => PredicateCheck.#json(item))) ||
      (PredicateCheck.#plain(value) && Object.values(value).every(item => PredicateCheck.#json(item)))
    );
  }

  static #everything(): Predicates.Allowed {
    return {};
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the node types belong to PredicateCheck
export namespace PredicateCheck {
  /** One node of the input */
  export interface Node {
    readonly kind: PredicateGroupKind | 'rule' | 'invalid';
    readonly value: unknown;
    readonly path: Predicates.Path;
    /** The groups above the node */
    readonly depth: number;
  }

  /** One check of a node: whether it fails, and the problem it reports then, at a path below the node's */
  export type Check = [fails: () => boolean, code: Predicates.Problem['code'], path: Predicates.Path, message: () => string];
}
