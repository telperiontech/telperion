import type { EnvParser } from './env-field';

/**
 * Checks for a secret environment variable, applied when the variable is set
 * (list it in {@link EnvRules.required} as well to require it)
 */
export interface SecretRule {
  /**
   * Fewest characters the value may have
   */
  minLength?: number;

  /**
   * Values that are known placeholders (e.g. `'change-me-in-production'`) and are refused
   */
  placeholders?: readonly string[];

  /**
   * Other variables the value must not equal, e.g. the secret of another service
   */
  distinctFrom?: readonly string[];
}

/**
 * Rules of a set of environment variables
 */
export interface EnvRuleSet {
  /**
   * Variables that must be set; unset, empty and whitespace-only values count as missing
   */
  required?: readonly string[];

  /**
   * Checks of secret variables by name
   */
  secrets?: Readonly<Record<string, SecretRule>>;
}

/**
 * Rules of the environment variables, for {@link defineEnv}
 */
export interface EnvRules extends EnvRuleSet {
  /**
   * Further rules applied, on top of the others, when `NODE_ENV` is `'production'`
   */
  production?: EnvRuleSet;

  /**
   * Parsers of variables by name (e.g. `EnvField.number(5432)`): the validated environment holds what they return
   * instead of the text, and a value a parser can't read is a problem like the others
   */
  fields?: Readonly<Record<string, EnvParser<unknown>>>;
}
