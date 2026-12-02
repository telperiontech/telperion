import { envProblems } from './env-problems';
import type { EnvRules } from './env-rules';
import { EnvValidationError } from './env-validation-error';
import { parseEnvFields } from './parse-env-fields';
import type { EnvValidator } from './typed-env';

/**
 * Creates a validator that fails fast on missing or weak environment variables at startup
 *
 * The validator checks every rule, throws one {@link EnvValidationError} listing all problems,
 * and returns the environment when it is valid. Unset, empty and whitespace-only values count as missing.
 * Rules under `production` apply on top of the others when `NODE_ENV` is `'production'`.
 * Error messages name variables, never their values.
 *
 * Without `fields` the environment is returned unchanged. With `fields` a copy is returned, in which every field
 * holds what its parser returned (e.g. a number for `EnvField.number()`).
 *
 * The result is typed from the rules ({@link TypedEnv}) when they are written inline:
 *
 * ```typescript
 * import { defineEnv, EnvField, type EnvOf, parseTrustProxy } from '@telperion/node-utils/env';
 *
 * export const validateEnv = defineEnv({
 *   required: ['JWT_SECRET', 'DB_HOST'],
 *   production: {
 *     required: ['TOKEN_ENCRYPTION_KEY'],
 *     secrets: {
 *       JWT_SECRET: { minLength: 32, placeholders: ['change-me-in-production'], distinctFrom: ['ADMIN_JWT_SECRET'] },
 *     },
 *   },
 *   fields: {
 *     DB_PORT: EnvField.number(5432),
 *     DB_SSL: EnvField.boolean(false),
 *     CORS_ORIGIN: EnvField.list(),
 *     TRUST_PROXY: parseTrustProxy,
 *   },
 * });
 *
 * export type Env = EnvOf<typeof validateEnv>;
 * // { JWT_SECRET: string; DB_HOST: string; TOKEN_ENCRYPTION_KEY?: string; DB_PORT: number; DB_SSL: boolean;
 * //   CORS_ORIGIN: string[]; TRUST_PROXY: string | number | boolean | undefined }
 *
 * ConfigModule.forRoot({ validate: validateEnv }); // NestJS: inject ConfigService<Env, true>
 * const env = validateEnv(process.env); // anywhere else
 * ```
 *
 * @param rules Required variables, checks of secrets (in every environment and in production) and parsers of fields
 * @returns A function that validates an environment and returns it, typed
 */
export function defineEnv<const R extends EnvRules>(rules: R): EnvValidator<R> {
  return (<E extends Record<string, unknown>>(env: E) => {
    const fields = rules.fields && parseEnvFields(rules.fields, env);
    const problems = [...envProblems(rules, env), ...(fields?.problems ?? [])];

    if (problems.length > 0) {
      throw new EnvValidationError(problems);
    }

    return fields ? { ...env, ...fields.values } : env;
  }) as EnvValidator<R>;
}
