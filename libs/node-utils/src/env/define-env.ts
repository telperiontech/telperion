import { envProblems } from './env-problems';
import type { EnvRules } from './env-rules';
import { EnvValidationError } from './env-validation-error';

/**
 * Creates a validator that fails fast on missing or weak environment variables at startup
 *
 * The validator checks every rule, throws one {@link EnvValidationError} listing all problems,
 * and returns the environment unchanged when it is valid. Unset, empty and whitespace-only values count as missing.
 * Rules under `production` apply on top of the others when `NODE_ENV` is `'production'`.
 * Error messages name variables, never their values.
 *
 * ```typescript
 * import { defineEnv } from '@telperion/node-utils/env';
 *
 * const validateEnv = defineEnv({
 *   required: ['JWT_SECRET', 'DB_HOST'],
 *   production: {
 *     required: ['TOKEN_ENCRYPTION_KEY'],
 *     secrets: {
 *       JWT_SECRET: { minLength: 32, placeholders: ['change-me-in-production'], distinctFrom: ['ADMIN_JWT_SECRET'] },
 *     },
 *   },
 * });
 *
 * ConfigModule.forRoot({ validate: validateEnv }); // NestJS
 * validateEnv(process.env); // anywhere else
 * ```
 *
 * @param rules Required variables and checks of secrets, in every environment and in production
 * @returns A function that validates an environment and returns it
 */
export function defineEnv(rules: EnvRules): <E extends Record<string, unknown>>(env: E) => E {
  return env => {
    const problems = envProblems(rules, env);

    if (problems.length > 0) {
      throw new EnvValidationError(problems);
    }

    return env;
  };
}
