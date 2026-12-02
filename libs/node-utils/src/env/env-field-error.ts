/**
 * Thrown by a field parser of {@link defineEnv} for a value it can't read
 *
 * The message completes a sentence that starts with the variable's name (e.g. `'must be a number'` →
 * `'DB_PORT must be a number'`), so it must not contain the value. Other errors a parser throws are reported as
 * `'<NAME> is invalid'`, without their message.
 */
export class EnvFieldError extends Error {
  override readonly name = 'EnvFieldError';

  /**
   * @param problem What is wrong with the value, without the variable's name or the value (e.g. `'must be a number'`)
   */
  constructor(problem: string) {
    super(problem);
  }
}
