import { Subject } from 'rxjs';

import { replayByKey } from './replay-by-key';

interface Message {
  from: string;
  text: string;
}

/** Records what an Observable delivers */
function record<T>() {
  const values: T[] = [];
  const state = { completed: false, error: undefined as unknown };

  return {
    values,
    state,
    observer: {
      next: (value: T) => values.push(value),
      complete: () => (state.completed = true),
      error: (error: unknown) => (state.error = error),
    },
  };
}

describe('replayByKey', () => {
  let source: Subject<Message>;
  let removals: Subject<string>;

  beforeEach(() => {
    source = new Subject();
    removals = new Subject();
  });

  const create = (bufferSize = 2) => replayByKey(source, { key: message => message.from, bufferSize, removals });
  const texts = (messages: Message[]) => messages.map(({ text }) => text);

  it('replays the values a key received before its subscriber, then new ones', () => {
    const buffers = create();
    const ada = record<Message>();

    buffers.connect();
    source.next({ from: 'ada', text: '1' });
    source.next({ from: 'alan', text: 'x' });
    source.next({ from: 'ada', text: '2' });
    buffers.of('ada').subscribe(ada.observer);
    source.next({ from: 'ada', text: '3' });

    expect(texts(ada.values)).toEqual(['1', '2', '3']);
  });

  it('keeps the latest bufferSize values per key', () => {
    const buffers = create(2);
    const ada = record<Message>();

    buffers.connect();
    ['1', '2', '3'].forEach(text => source.next({ from: 'ada', text }));
    buffers.of('ada').subscribe(ada.observer);

    expect(texts(ada.values)).toEqual(['2', '3']);
  });

  it('starts buffering at the first subscription when it comes before the first value', () => {
    const buffers = create(1);
    const early = record<Message>();
    const late = record<Message>();

    buffers.connect();
    buffers.of('ada').subscribe(early.observer);
    source.next({ from: 'ada', text: '1' });
    buffers.of('ada').subscribe(late.observer);

    expect(texts(early.values)).toEqual(['1']);
    expect(texts(late.values)).toEqual(['1']);
  });

  it('does not see values before connect', () => {
    const buffers = create();
    const ada = record<Message>();

    source.next({ from: 'ada', text: 'lost' });
    buffers.connect();
    buffers.of('ada').subscribe(ada.observer);

    expect(ada.values).toEqual([]);
  });

  it('stops buffering when the connection is unsubscribed', () => {
    const buffers = create();
    const ada = record<Message>();

    buffers.connect().unsubscribe();
    source.next({ from: 'ada', text: '1' });
    buffers.of('ada').subscribe(ada.observer);

    expect(ada.values).toEqual([]);
    expect(source.observed).toBe(false);
  });

  it('completes and drops the buffer of a removed key', () => {
    const buffers = create();
    const before = record<Message>();
    const after = record<Message>();
    const ada$ = buffers.of('ada');

    buffers.connect();
    source.next({ from: 'ada', text: 'old' });
    ada$.subscribe(before.observer);
    removals.next('ada');
    source.next({ from: 'ada', text: 'new' });
    ada$.subscribe(after.observer);

    expect(texts(before.values)).toEqual(['old']);
    expect(before.state.completed).toBe(true);
    expect(texts(after.values)).toEqual(['new']);
    expect(after.state.completed).toBe(false);
  });

  it('completes every buffer, current and later, when the source completes', () => {
    const buffers = create();
    const current = record<Message>();
    const later = record<Message>();

    buffers.connect();
    source.next({ from: 'ada', text: '1' });
    buffers.of('ada').subscribe(current.observer);
    source.complete();
    buffers.of('alan').subscribe(later.observer);

    expect(current.state.completed).toBe(true);
    expect(later.state.completed).toBe(true);
  });

  it('errors every buffer, current and later, when the source errors', () => {
    const buffers = create();
    const current = record<Message>();
    const later = record<Message>();
    const error = new Error('lost');

    buffers.connect();
    buffers.of('ada').subscribe(current.observer);
    source.error(error);
    buffers.of('alan').subscribe(later.observer);

    expect(current.state.error).toBe(error);
    expect(later.state.error).toBe(error);
  });

  it('works without removals', () => {
    const buffers = replayByKey(source, { key: message => message.from, bufferSize: 1 });
    const ada = record<Message>();

    buffers.connect();
    source.next({ from: 'ada', text: '1' });
    buffers.of('ada').subscribe(ada.observer);

    expect(texts(ada.values)).toEqual(['1']);
  });
});
