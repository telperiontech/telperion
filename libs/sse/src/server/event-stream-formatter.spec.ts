import { firstValueFrom, from, of, toArray } from 'rxjs';

import { EventStreamParser } from '../parser/event-stream-parser';
import type { EventStreamItem } from '../parser/server-sent-event';
import { EventStreamFormatter } from './event-stream-formatter';
import type { OutgoingEventStreamItem } from './outgoing-event';

/** The text split into chunks of `size` characters, so lines and line endings break across chunks */
const chunks = (text: string, size: number) => Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, (i + 1) * size));
const parse = (text: string, size = 3): Promise<EventStreamItem[]> => firstValueFrom(from(chunks(text, size)).pipe(EventStreamParser.parse(), toArray()));

describe('EventStreamFormatter', () => {
  describe('event', () => {
    it('writes the event, data and id fields, then a blank line', () => {
      expect(EventStreamFormatter.event({ type: 'greeting', data: 'hello', id: 1 })).toBe('event: greeting\ndata: hello\nid: 1\n\n');
    });

    it('leaves out a missing type and id', () => {
      expect(EventStreamFormatter.event({ data: 'hello' })).toBe('data: hello\n\n');
    });

    it('writes one data field per line, whatever the line endings', () => {
      expect(EventStreamFormatter.event({ data: 'a\nb\r\nc\rd' })).toBe('data: a\ndata: b\ndata: c\ndata: d\n\n');
    });

    it('writes empty data as an empty data field', () => {
      expect(EventStreamFormatter.event({ data: '' })).toBe('data: \n\n');
    });

    it('refuses a line break in the type or id, and a NUL in the id', () => {
      expect(() => EventStreamFormatter.event({ type: 'a\nb', data: '' })).toThrow(RangeError);
      expect(() => EventStreamFormatter.event({ data: '', id: 'a\rb' })).toThrow(RangeError);
      expect(() => EventStreamFormatter.event({ data: '', id: 'a\0b' })).toThrow(RangeError);
    });
  });

  describe('retry', () => {
    it('writes a retry field', () => {
      expect(EventStreamFormatter.retry(1500)).toBe('retry: 1500\n\n');
    });

    it('refuses a negative or fractional time', () => {
      expect(() => EventStreamFormatter.retry(-1)).toThrow(RangeError);
      expect(() => EventStreamFormatter.retry(1.5)).toThrow(RangeError);
      expect(() => EventStreamFormatter.retry(NaN)).toThrow(RangeError);
    });
  });

  it('id writes an id field alone', () => {
    expect(EventStreamFormatter.id('42')).toBe('id: 42\n\n');
  });

  it('comment writes one comment line per line', () => {
    expect(EventStreamFormatter.comment('keep\nalive')).toBe(': keep\n: alive\n\n');
  });

  it('item writes each kind of item', () => {
    expect(EventStreamFormatter.item({ type: 'event', event: { data: 'x' } })).toBe('data: x\n\n');
    expect(EventStreamFormatter.item({ type: 'retry', retry: 10 })).toBe('retry: 10\n\n');
    expect(EventStreamFormatter.item({ type: 'id', id: 7 })).toBe('id: 7\n\n');
    expect(EventStreamFormatter.item({ type: 'comment', comment: 'hi' })).toBe(': hi\n\n');
  });

  it('format() writes a stream of items', async () => {
    const written = await firstValueFrom(
      of<OutgoingEventStreamItem[]>({ type: 'retry', retry: 5 }, { type: 'event', event: { type: 'a', data: '1' } }).pipe(EventStreamFormatter.format(), toArray()),
    );

    expect(written).toEqual(['retry: 5\n\n', 'event: a\ndata: 1\n\n']);
  });

  it('format() errors on an item it cannot write', async () => {
    await expect(firstValueFrom(of<OutgoingEventStreamItem[]>({ type: 'retry', retry: -5 }).pipe(EventStreamFormatter.format()))).rejects.toThrow(RangeError);
  });

  describe('round trip through EventStreamParser', () => {
    it('reads back what was written', async () => {
      const items: OutgoingEventStreamItem[] = [
        { type: 'event', event: { data: 'plain' } },
        { type: 'comment', comment: 'keep-alive' },
        { type: 'event', event: { type: 'update', data: '  leading spaces\nline two\r\nline three\n', id: 'a-1' } },
        { type: 'retry', retry: 2500 },
        { type: 'event', event: { data: '', id: 2 } },
        { type: 'event', event: { type: 'unicode', data: 'ğüşiöç 🌲 : colon: inside' } },
        { type: 'id', id: 'last' },
        { type: 'event', event: { data: 'data: looks like a field' } },
      ];

      for (const size of [1, 3, 64]) {
        await expect(parse(items.map(item => EventStreamFormatter.item(item)).join(''), size)).resolves.toEqual([
          { type: 'event', event: { type: 'message', data: 'plain', id: '' } },
          { type: 'event', event: { type: 'update', data: '  leading spaces\nline two\nline three\n', id: 'a-1' } },
          { type: 'retry', retry: 2500 },
          { type: 'event', event: { type: 'message', data: '', id: '2' } },
          { type: 'event', event: { type: 'unicode', data: 'ğüşiöç 🌲 : colon: inside', id: '2' } },
          { type: 'id', id: 'last' },
          { type: 'event', event: { type: 'message', data: 'data: looks like a field', id: 'last' } },
        ]);
      }
    });

    it('writes back what the parser read', async () => {
      const text = 'event: a\ndata: 1\ndata: 2\nid: x\n\nretry: 100\n\nid: y\n\ndata: 3\n\n';
      const parsed = await parse(text);

      await expect(parse(parsed.map(item => EventStreamFormatter.item(item)).join(''))).resolves.toEqual(parsed);
    });
  });
});
