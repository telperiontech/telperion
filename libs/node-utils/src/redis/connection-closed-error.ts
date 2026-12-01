/**
 * Errors the streams of a {@link RedisPubSub} when its subscriber connection closes, with the
 * connection's last error (if any) as `cause`. Available as `RedisPubSub.ConnectionClosedError`.
 */
export class RedisConnectionClosedError extends Error {
  override readonly name = 'RedisConnectionClosedError';

  /**
   * @param options The error that closed the connection, as `cause`
   */
  constructor(options?: ErrorOptions) {
    super('The Redis subscriber connection closed', options);
  }
}
