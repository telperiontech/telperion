/**
 * Thrown by a validator of {@link defineEnv} with every problem the environment has
 *
 * The problems name variables, never their values, so the error can be logged.
 */
export class EnvValidationError extends Error {
  override readonly name = 'EnvValidationError';

  /**
   * @param problems What is wrong, one entry per problem (e.g. `'JWT_SECRET is required'`)
   */
  constructor(readonly problems: readonly string[]) {
    super(['Invalid environment variables:', ...problems.map(problem => `- ${problem}`)].join('\n'));
  }
}
