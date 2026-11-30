import { firstValueFrom, from, toArray } from 'rxjs';

import { EventStreamParser } from './event-stream-parser';
import type { EventStreamItem } from './server-sent-event';

describe('EventStreamParser', () => {
  const parse = (chunks: string[], lastEventId?: string): Promise<EventStreamItem[]> =>
    firstValueFrom(from(chunks).pipe(EventStreamParser.parse(lastEventId), toArray()));
  const event = (data: string, type = 'message', id = '') => ({ type: 'event', event: { type, data, id } });

  it('should read events with their type, data and id', async () => {
    expect(await parse(['id: 1\nevent: item.created\ndata: {"id":"a"}\n\ndata: second\n\n'])).toEqual([
      event('{"id":"a"}', 'item.created', '1'),
      event('second', 'message', '1'),
    ]);
  });

  it('should join data lines, strip one leading space and read fields without a colon', async () => {
    expect(await parse(['event:update\ndata:  first line\ndata:second line\ndata\n\n'])).toEqual([
      event(' first line\nsecond line\n', 'update'),
    ]);
  });

  it('should join chunks split anywhere, with any line ending', async () => {
    expect(await parse(['data: o', 'ne\r', '\n\r', '\ndata: two\r\r', 'data: three\n', '\n'])).toEqual([
      event('one'),
      event('two'),
      event('three'),
    ]);
  });

  it('should skip comments, unknown fields and blocks without data', async () => {
    expect(await parse([': keep-alive\n\nevent: ping\n\nfoo: bar\ndata: real\n\n'])).toEqual([event('real')]);
  });

  it('should skip a byte order mark at the start only', async () => {
    expect(await parse(['', '﻿data: a\n\n', '﻿data: b\n\n'])).toEqual([event('a')]);
  });

  it('should drop an event the stream ends before completing', async () => {
    expect(await parse(['data: done\n\ndata: half'])).toEqual([event('done')]);
  });

  it('should carry the last event id over and report changes without an event', async () => {
    expect(await parse(['id: 5\n\ndata: a\n\nid\n\nid\n\ndata: b\n\n'])).toEqual([
      { type: 'id', id: '5' },
      event('a', 'message', '5'),
      { type: 'id', id: '' },
      event('b'),
    ]);
  });

  it('should ignore ids with NULL', async () => {
    expect(await parse(['id: 1\ndata: a\n\nid: 2\0\ndata: b\n\n'])).toEqual([event('a', 'message', '1'), event('b', 'message', '1')]);
  });

  it('should start from the given last event id', async () => {
    expect(await parse(['data: a\n\n'], '7')).toEqual([event('a', 'message', '7')]);
  });

  it('should read retry fields with digits only, in order', async () => {
    expect(await parse(['retry: 1500\nretry: 1.5\nretry: x\ndata: a\n\nretry: 0\n'])).toEqual([
      { type: 'retry', retry: 1500 },
      event('a'),
      { type: 'retry', retry: 0 },
    ]);
  });
});
