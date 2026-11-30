/**
 * Errors the streams of a {@link PgNotifications} when its connection ends without an error event,
 * e.g. when the server closes it. Available as `PgNotifications.ConnectionEndedError`.
 */
export class ConnectionEndedError extends Error {
  override readonly name = 'ConnectionEndedError';

  constructor() {
    super('The Postgres notification connection ended');
  }
}
