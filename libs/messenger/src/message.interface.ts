/**
 * A request on the wire: the `path` a {@link Listen} handler is registered for, the `body` (the argument of the
 * {@link Request} stub) and the `id` its responses are matched by
 */
export interface Message<T = any> {
  path: string;
  body: T;
  id: string;
  error?: any;
}
