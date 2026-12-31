import { afterEach, describe, expect, it, vi } from 'vitest';
import { Observable, Subject } from 'rxjs';

import { EventMessage } from './event-message.interface';
import { MessageEndpoint } from './message-endpoint';
import { MessageHost } from './message-host';
import { Publish } from './publish.decorator';
import { EVENTS$, PUBLISH, RESPONSE } from './selectors';
import { Subscribe } from './subscribe.decorator';

/** Every endpoint on one bus: what one publishes, all of them receive, the publisher included */
class BusEndpoint extends MessageHost {
  protected [EVENTS$]: Observable<EventMessage>;

  constructor(private bus: Subject<EventMessage>) {
    super();

    this[EVENTS$] = MessageEndpoint.eventsOf(bus);
  }

  @Publish('greeting')
  greet(_name: string): void {}

  @Subscribe('greeting')
  greetings(): Observable<string> {
    return null!;
  }

  protected [PUBLISH](event: EventMessage) {
    this.bus.next(event);
  }

  protected [RESPONSE]() {}
}

/** What subscribers of `values$` get */
function record<T>(values$: Observable<T>) {
  const values: T[] = [];
  const errors: unknown[] = [];

  values$.subscribe({ next: value => values.push(value), error: error => errors.push(error) });

  return { values, errors };
}

const EVENT: EventMessage = { topic: 'greeting', body: 'Ada', publisher: 'other' };
/** Runtimes that cannot create a publisher id */
const RUNTIMES: [string, unknown][] = [
  ['no global crypto', undefined],
  ['a crypto without getRandomValues', { subtle: {} }],
];

describe('publisher id', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is created once, by the first event, and stays the same', () => {
    const getRandomValues = vi.fn((values: Uint32Array) => values.fill(getRandomValues.mock.calls.length));

    vi.stubGlobal('crypto', { getRandomValues });

    const bus = new Subject<EventMessage>();
    const endpoint = new BusEndpoint(bus);
    const published = record(bus).values;

    record(endpoint.greetings());
    expect(getRandomValues).not.toHaveBeenCalled();

    endpoint.greet('a');
    endpoint.greet('b');
    bus.next(EVENT);
    endpoint.greet('c');

    expect(getRandomValues).toHaveBeenCalledOnce();
    expect(published.filter(event => event !== EVENT).map(({ publisher }) => publisher))
      .toEqual(Array(3).fill('00000001'.repeat(4)));
  });

  it('differs between two endpoints', () => {
    const bus = new Subject<EventMessage>();
    const published = record(bus).values;

    new BusEndpoint(bus).greet('a');
    new BusEndpoint(bus).greet('b');

    expect(new Set(published.map(({ publisher }) => publisher)).size).toBe(2);
  });

  it('keeps own events out, and others in, when an event arrives before it exists', () => {
    const bus = new Subject<EventMessage>();
    const endpoint = new BusEndpoint(bus);
    const { values } = record(endpoint.greetings());

    bus.next(EVENT);
    endpoint.greet('own');
    bus.next({ ...EVENT, body: 'Grace' });

    expect(values).toEqual(['Ada', 'Grace']);
  });

  it('is the same through a proxy of the endpoint', () => {
    const endpoint = new BusEndpoint(new Subject());
    const { values } = record(endpoint.greetings());

    new Proxy(endpoint, {}).greet('own');

    expect(values).toEqual([]);
  });

  describe.each(RUNTIMES)('with %s', (_name, crypto) => {
    it('publishing throws, and sends nothing', () => {
      vi.stubGlobal('crypto', crypto);

      const bus = new Subject<EventMessage>();
      const endpoint = new BusEndpoint(bus);
      const published = record(bus).values;

      expect(() => endpoint.greet('Ada')).toThrow('crypto.getRandomValues');
      expect(published).toEqual([]);
    });

    it('a subscription fails at the first event of its topic', () => {
      vi.stubGlobal('crypto', crypto);

      const bus = new Subject<EventMessage>();
      const { values, errors } = record(new BusEndpoint(bus).greetings());

      bus.next({ ...EVENT, topic: 'farewell' });
      expect(errors).toEqual([]);

      bus.next(EVENT);
      expect(values).toEqual([]);
      expect(errors).toEqual([expect.objectContaining({ message: expect.stringContaining('crypto.getRandomValues') })]);
    });
  });
});
