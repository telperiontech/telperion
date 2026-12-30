/** The error of `session.run()` when there is no session to run with, or it became another one before the work began */
export class SessionMissing extends Error {
  override readonly name = 'SessionMissing';

  constructor() {
    super('There is no session');
  }
}
