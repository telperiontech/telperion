import type { EnvParser } from './env-field';
import { EnvFieldError } from './env-field-error';

/**
 * The values of the fields of an environment, and what is wrong with them
 */
export interface ParsedEnvFields {
  readonly values: Readonly<Record<string, unknown>>;
  readonly problems: readonly string[];
}

type FieldResult = { readonly name: string; readonly value: unknown } | { readonly problem: string };

/**
 * Reads every field of an environment with its parser
 *
 * Parsers get the trimmed value, or `undefined` for unset, empty and whitespace-only values. Problems name
 * variables, never their values.
 */
export function parseEnvFields(fields: Readonly<Record<string, EnvParser<unknown>>>, env: Readonly<Record<string, unknown>>): ParsedEnvFields {
  const results = Object.entries(fields).map(([name, parse]) => parseField(name, parse, String(env[name] ?? '').trim() || undefined));

  return {
    values: Object.fromEntries(results.flatMap(result => ('name' in result ? [[result.name, result.value]] : []))),
    problems: results.flatMap(result => ('problem' in result ? [result.problem] : [])),
  };
}

function parseField(name: string, parse: EnvParser<unknown>, value: string | undefined): FieldResult {
  try {
    return { name, value: parse(value) };
  } catch (error) {
    return { problem: error instanceof EnvFieldError ? `${name} ${error.message}` : `${name} is invalid` };
  }
}
