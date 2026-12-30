/** A message on the wire. The peer may send any object, so nothing is known of it but that it may have a `type` */
export interface RTCWireMessage {
  readonly type?: unknown;
}

/** What a frame that carries no message reads as: a message without a type, which no side receives */
const NO_MESSAGE: RTCWireMessage = {};

/**
 * Reads a frame of the data channel. Never throws: a frame that is not the JSON text of an object
 * (malformed text, another JSON value, binary data) reads as a message without a type.
 *
 * @param frame The `data` of the channel's `message` event
 */
export function parseFrame(frame: unknown): RTCWireMessage {
  const value = typeof frame === 'string' ? parseJson(frame) : undefined;

  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : NO_MESSAGE;
}

/** The value of a JSON text, or `undefined` when it is malformed */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
