import { map, type OperatorFunction } from 'rxjs';

import type { OutgoingEvent, OutgoingEventStreamItem } from './outgoing-event';

/**
 * Writes the `text/event-stream` format, the write side of `EventStreamParser`: what it writes, the parser reads
 * back as it was sent.
 *
 * Each method returns one complete block, ending with the blank line that dispatches it. A value that would
 * break the format (a line break in an event type or ID, a NUL in an ID, a negative or fractional `retry`)
 * throws a `RangeError`.
 */
export class EventStreamFormatter {
  /**
   * An operator that writes each item as its block, symmetric to `EventStreamParser.parse()`.
   *
   * ```typescript
   * import { interval, map } from 'rxjs';
   * import { EventStreamFormatter } from '@telperion/sse/server';
   *
   * interval(1000).pipe(
   *   map(i => ({ type: 'event' as const, event: { type: 'tick', data: String(i), id: i } })),
   *   EventStreamFormatter.format(),
   * ); // 'event: tick\ndata: 0\nid: 0\n\n', …
   * ```
   */
  static format(): OperatorFunction<OutgoingEventStreamItem, string> {
    return map(item => EventStreamFormatter.item(item));
  }

  /**
   * One item as its block
   */
  static item(item: OutgoingEventStreamItem): string {
    switch (item.type) {
      case 'event':
        return EventStreamFormatter.event(item.event);
      case 'retry':
        return EventStreamFormatter.retry(item.retry);
      case 'id':
        return EventStreamFormatter.id(item.id);
      case 'comment':
        return EventStreamFormatter.comment(item.comment);
    }
  }

  /**
   * An event: its `event` field, one `data` field per line of `data`, and its `id` field
   *
   * ```typescript
   * EventStreamFormatter.event({ type: 'greeting', data: 'hello\nworld', id: 1 });
   * // 'event: greeting\ndata: hello\ndata: world\nid: 1\n\n'
   * ```
   */
  static event({ type, data, id }: OutgoingEvent): string {
    return EventStreamFormatter.#block([
      ...(type ? [EventStreamFormatter.#field('event', type)] : []),
      ...EventStreamFormatter.#lines(data).map(line => `data: ${line}`),
      ...(id === undefined ? [] : [EventStreamFormatter.#field('id', id)]),
    ]);
  }

  /**
   * Sets the client's reconnection time
   *
   * @param milliseconds A non-negative integer
   */
  static retry(milliseconds: number): string {
    if (!Number.isSafeInteger(milliseconds) || milliseconds < 0) {
      throw new RangeError(`An event stream retry must be a non-negative integer, got ${milliseconds}`);
    }

    return EventStreamFormatter.#block([`retry: ${milliseconds}`]);
  }

  /**
   * Sets the last event ID without an event
   */
  static id(id: string | number): string {
    return EventStreamFormatter.#block([EventStreamFormatter.#field('id', id)]);
  }

  /**
   * A comment, one comment line per line of `text`. Clients ignore it; it is often sent to keep a connection open.
   */
  static comment(text: string): string {
    return EventStreamFormatter.#block(EventStreamFormatter.#lines(text).map(line => `: ${line}`));
  }

  static #block(lines: string[]): string {
    return lines.map(line => `${line}\n`).join('') + '\n';
  }

  static #lines(text: string): string[] {
    return text.split(/\r\n|\r|\n/);
  }

  /**
   * A single-line field; the parser would read a line break as the end of the field, and drops an ID with a NUL
   */
  static #field(name: 'event' | 'id', value: string | number): string {
    const text = String(value);

    if (/[\r\n]/.test(text) || (name === 'id' && text.includes('\0'))) {
      throw new RangeError(`An event stream ${name} cannot contain ${name === 'id' ? 'a line break or NUL' : 'a line break'}: ${JSON.stringify(text)}`);
    }

    return `${name}: ${text}`;
  }
}
