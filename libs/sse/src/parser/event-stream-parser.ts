import { mergeMap, type OperatorFunction, scan } from 'rxjs';

import type { EventStreamItem } from './server-sent-event';

/**
 * State of the parser between chunks
 */
interface ParserState {
  /**
   * Whether text has arrived; a byte order mark is only skipped at the very start
   */
  started: boolean;

  /**
   * Text after the last complete line
   */
  rest: string;

  /**
   * The event type buffer
   */
  type: string;

  /**
   * The data buffer, one entry per `data` field
   */
  data: string[];

  /**
   * The last event ID buffer
   */
  id: string;

  /**
   * The last event ID as of the latest dispatch, to tell when a block without data changed it
   */
  dispatchedId: string;

  /**
   * What the latest chunk completed
   */
  items: EventStreamItem[];
}

/**
 * Parses a `text/event-stream` body as the WHATWG HTML standard describes it ("Parsing an event stream").
 */
export class EventStreamParser {
  /**
   * An operator that turns decoded text chunks of an event stream into its events, reconnection times and
   * ID changes. Chunks may split lines and line endings anywhere; CRLF, LF and CR all end a line. An event
   * that the stream ends before completing is dropped, as the standard says.
   *
   * ```typescript
   * import { from } from 'rxjs';
   * import { EventStreamParser } from '@telperion/sse/parser';
   *
   * from(response.body.pipeThrough(new TextDecoderStream()))
   *   .pipe(EventStreamParser.parse())
   *   .subscribe(item => item.type === 'event' && console.log(item.event.data));
   * ```
   *
   * @param lastEventId The last event ID to start from, e.g. the one a reconnection resumes after
   */
  static parse(lastEventId = ''): OperatorFunction<string, EventStreamItem> {
    return chunks =>
      chunks.pipe(
        scan(EventStreamParser.#chunk, {
          started: false,
          rest: '',
          type: '',
          data: [],
          id: lastEventId,
          dispatchedId: lastEventId,
          items: [],
        } satisfies ParserState),
        mergeMap(state => state.items),
      );
  }

  /**
   * Reads the complete lines of `chunk`, after the rest of the previous one. A trailing CR waits for a possible LF.
   */
  static #chunk(state: ParserState, chunk: string): ParserState {
    const text = state.started ? state.rest + chunk : chunk.replace(/^﻿/, '');
    const held = text.endsWith('\r') ? 1 : 0;
    const lines = text.slice(0, text.length - held).split(/\r\n|\r|\n/);
    const rest = (lines.pop() ?? '') + text.slice(text.length - held);

    return { ...lines.reduce(EventStreamParser.#line, { ...state, items: [] }), started: state.started || chunk !== '', rest };
  }

  static #line(state: ParserState, line: string): ParserState {
    if (line === '') return EventStreamParser.#dispatch(state);

    if (line.startsWith(':')) return state;

    const colon = line.indexOf(':');
    const field = colon < 0 ? line : line.slice(0, colon);
    const raw = colon < 0 ? '' : line.slice(colon + 1);
    const value = raw.startsWith(' ') ? raw.slice(1) : raw;

    switch (field) {
      case 'event':
        return { ...state, type: value };
      case 'data':
        return { ...state, data: [...state.data, value] };
      case 'id':
        return value.includes('\0') ? state : { ...state, id: value };
      case 'retry':
        return /^\d+$/.test(value) ? { ...state, items: [...state.items, { type: 'retry', retry: Number(value) }] } : state;
      default:
        return state;
    }
  }

  /**
   * A blank line dispatches the buffered event; without data there is no event, but the last event ID still changes
   */
  static #dispatch(state: ParserState): ParserState {
    const reset = { ...state, type: '', data: [], dispatchedId: state.id };

    if (state.data.length > 0) {
      return { ...reset, items: [...state.items, { type: 'event', event: { type: state.type || 'message', data: state.data.join('\n'), id: state.id } }] };
    }

    return state.id === state.dispatchedId ? reset : { ...reset, items: [...state.items, { type: 'id', id: state.id }] };
  }
}
