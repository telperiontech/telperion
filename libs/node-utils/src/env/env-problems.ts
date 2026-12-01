import type { EnvRules, SecretRule } from './env-rules';

type ReadEnv = (name: string) => string;

/**
 * Lists what is wrong with an environment, without repeating a problem; empty when it is valid
 *
 * Values are read trimmed, so whitespace-only values count as missing. Messages name variables, never their values.
 */
export function envProblems(rules: EnvRules, env: Readonly<Record<string, unknown>>): readonly string[] {
  const read: ReadEnv = name => String(env[name] ?? '').trim();
  const sets = env['NODE_ENV'] === 'production' && rules.production ? [rules, rules.production] : [rules];
  const missing = sets
    .flatMap(set => set.required ?? [])
    .filter(name => !read(name))
    .map(name => `${name} is required`);
  const weak = sets
    .flatMap(set => Object.entries(set.secrets ?? {}))
    .flatMap(([name, rule]) => secretProblems(name, rule, read));

  return [...new Set([...missing, ...weak])];
}

/**
 * Problems of one set secret; none when it is unset
 */
function secretProblems(name: string, { minLength = 0, placeholders = [], distinctFrom = [] }: SecretRule, read: ReadEnv): readonly string[] {
  const value = read(name);

  return value
    ? [
        ...(placeholders.includes(value) ? [`${name} is a placeholder, set a real secret`] : []),
        ...(value.length < minLength ? [`${name} must be at least ${minLength} characters`] : []),
        ...distinctFrom.filter(other => read(other) === value).map(other => `${name} must differ from ${other}`),
      ]
    : [];
}
