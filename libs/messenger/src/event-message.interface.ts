/**
 * An event on the wire: the `topic` a {@link Subscribe} stub listens to, the `body` (the argument of the
 * {@link Publish} stub) and the id of the object that published it, so that it does not receive its own events
 */
export interface EventMessage<T = unknown> {
  topic: string;
  body: T;
  publisher: string;
}
