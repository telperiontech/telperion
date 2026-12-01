import { EnvValidationError } from '@telperion/node-utils/env/env-validation-error';

/**
 * Environment variables {@link substituteEnv} reads, e.g. `process.env`
 */
export type SubstitutionEnv = Readonly<Record<string, string | undefined>>;

/**
 * `${NAME}` references; nothing else that starts with `$` (e.g. bcrypt hashes like `$2b$10$...`)
 */
const REFERENCE = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/**
 * Replaces `${NAME}` references in every string of a parsed configuration with environment variables
 *
 * Works on the parsed value (e.g. the result of a YAML or JSON parser), not on the text, so comments are
 * ignored and a substituted value can't change the structure. Arrays and plain objects are walked;
 * strings are substituted; every other value (numbers, booleans, `null`, class instances) is kept as it is.
 *
 * Only `${NAME}` is recognized, so `$` elsewhere (bcrypt hashes like `$2b$10$...`, prices) is untouched.
 *
 * ```typescript
 * import { substituteEnv } from '@telperion/node-utils/env';
 * import { parse } from 'yaml';
 *
 * const config = substituteEnv(parse(await readFile('config.yaml', 'utf8')));
 * // clients:
 * //   - id: web
 * //     secret: ${WEB_CLIENT_SECRET}
 * ```
 *
 * @param value The parsed configuration
 * @param env The variables to substitute
 * @returns A copy of `value` with every reference replaced
 * @throws EnvValidationError naming every referenced variable that is unset or empty (never a value)
 */
export function substituteEnv<T>(value: T, env: SubstitutionEnv = process.env): T {
  const missing = [...new Set(references(value))].filter(name => !env[name]);

  if (missing.length) {
    throw new EnvValidationError(missing.map(name => `${name} is referenced in the configuration but not set`));
  }

  return substitute(value, env) as T;
}

/**
 * Names of the variables referenced anywhere in the value
 */
function references(value: unknown): string[] {
  return typeof value === 'string'
    ? [...value.matchAll(REFERENCE)].map(([, name]) => name!)
    : children(value).flatMap(references);
}

/**
 * The value with every reference replaced; every referenced variable is set
 */
function substitute(value: unknown, env: SubstitutionEnv): unknown {
  if (typeof value === 'string') {
    return value.replace(REFERENCE, (_reference, name: string) => env[name]!);
  }

  if (Array.isArray(value)) {
    return value.map(item => substitute(item, env));
  }

  return isPlainObject(value) ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, substitute(child, env)])) : value;
}

/**
 * The values inside an array or a plain object; none for anything else
 */
function children(value: unknown): unknown[] {
  return Array.isArray(value) ? value : isPlainObject(value) ? Object.values(value) : [];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  const prototype = typeof value === 'object' && value !== null ? Object.getPrototypeOf(value) : undefined;

  return prototype === Object.prototype || prototype === null;
}
