import { afterEach, describe, expect, it, vi } from 'vitest';
import { config, NEVER, Observable, Subject } from 'rxjs';

import { EventMessage } from './event-message.interface';
import { MessageClient } from './message-client';
import { MessageEndpoint } from './message-endpoint';
import { Publish } from './publish.decorator';
import { EVENTS$, GET_NEW_ID, PUBLISH, RESPONSES$, SEND } from './selectors';
import { Subscribe } from './subscribe.decorator';

/** Every endpoint on one bus: what one publishes, all of them receive, the publisher included */
class BusEndpoint extends MessageClient {
  protected [RESPONSES$] = NEVER;
  protected [EVENTS$]: Observable<EventMessage>;
  readonly published: EventMessage[] = [];

  constructor(private bus: Subject<unknown>, private failure?: () => never) {
    super();

    this[EVENTS$] = MessageEndpoint.eventsOf(bus);
  }

  @Publish('greeting')
  greet(_name: string): void {}

  @Subscribe('greeting')
  greetings(): Observable<string> {
    return null!;
  }

  @Subscribe('farewell')
  farewells(): Observable<string> {
    return null!;
  }

  protected [PUBLISH](event: EventMessage) {
    this.failure?.();
    this.published.push(event);
    this.bus.next(event);
  }

  protected [SEND]() {}

  protected [GET_NEW_ID]() {
    return '';
  }
}

function record<T>(values$: Observable<T>): T[] {
  const values: T[] = [];

  values$.subscribe(value => values.push(value));

  return values;
}

describe('@Publish / @Subscribe', () => {
  afterEach(() => {
    config.onUnhandledError = null;
  });

  it('publishes the argument as the body, under the topic, with a publisher id', () => {
    const endpoint = new BusEndpoint(new Subject());

    endpoint.greet('Ada');

    expect(endpoint.published).toEqual([{ topic: 'greeting', body: 'Ada', publisher: expect.any(String) }]);
  });

  it('gives each endpoint a publisher id of its own', () => {
    const bus = new Subject<unknown>();
    const first = new BusEndpoint(bus);
    const second = new BusEndpoint(bus);

    first.greet('a');
    second.greet('b');

    expect(first.published[0].publisher).not.toEqual(second.published[0].publisher);
  });

  it('delivers the bodies of a topic to the other endpoints, and not back to the publisher', () => {
    const bus = new Subject<unknown>();
    const publisher = new BusEndpoint(bus);
    const subscriber = new BusEndpoint(bus);
    const received = record(subscriber.greetings());
    const echoed = record(publisher.greetings());
    const farewells = record(subscriber.farewells());

    publisher.greet('Ada');

    expect(received).toEqual(['Ada']);
    expect(echoed).toEqual([]);
    expect(farewells).toEqual([]);
  });

  it('does not replay events to late subscribers', () => {
    const bus = new Subject<unknown>();
    const publisher = new BusEndpoint(bus);
    const subscriber = new BusEndpoint(bus);

    publisher.greet('early');

    const received = record(subscriber.greetings());

    publisher.greet('late');

    expect(received).toEqual(['late']);
  });

  it('ignores requests and responses', () => {
    const bus = new Subject<unknown>();
    const subscriber = new BusEndpoint(bus);
    const received = record(subscriber.greetings());

    bus.next({ path: 'greeting', body: 'request', id: '1' });
    bus.next({ id: '1', body: 'response', completed: false });
    bus.next(null);
    bus.next('greeting');

    expect(received).toEqual([]);
  });

  it('drops an event that fails to send, without throwing', async () => {
    const endpoint = new BusEndpoint(new Subject(), () => {
      throw new Error('closed');
    });
    const unhandled = vi.fn();

    process.on('unhandledRejection', unhandled);

    expect(() => endpoint.greet('Ada')).not.toThrow();
    await new Promise(resolve => setTimeout(resolve, 0));

    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('keeps delivering to the other subscribers when one throws', async () => {
    const reported: unknown[] = [];

    config.onUnhandledError = error => reported.push(error);

    const bus = new Subject<unknown>();
    const publisher = new BusEndpoint(bus);
    const subscriber = new BusEndpoint(bus);

    subscriber.greetings().subscribe(() => {
      throw new Error('subscriber failed');
    });

    const received = record(subscriber.greetings());

    publisher.greet('a');
    publisher.greet('b');

    expect(received).toEqual(['a', 'b']);
    // RxJS reports the thrown errors as unhandled, on a later task
    await vi.waitFor(() => expect(reported).toHaveLength(2));
  });
});
