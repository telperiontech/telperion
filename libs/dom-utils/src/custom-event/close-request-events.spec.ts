import { afterEach, describe, expect, it, vi } from 'vitest';

import { details } from '../../testing/custom-event';
import './close-request-events';

/** A CloseWatcher the test closes: `latest` is the newest one that is not destroyed */
class FakeCloseWatcher extends EventTarget {
  static readonly live = new Set<FakeCloseWatcher>();

  constructor() {
    super();
    FakeCloseWatcher.live.add(this);
  }

  static get latest(): FakeCloseWatcher | undefined {
    return [...FakeCloseWatcher.live].at(-1);
  }

  destroy(): void {
    FakeCloseWatcher.live.delete(this);
  }
}

describe('tpcloserequest', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeCloseWatcher.live.clear();
  });

  /** A keydown event */
  function key(name: string, prevented = false): Event {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: name });

    [event].filter(() => prevented).forEach(cancelled => cancelled.preventDefault());

    return event;
  }

  it('fires when a CloseWatcher of its own closes, and watches again', () => {
    vi.stubGlobal('CloseWatcher', FakeCloseWatcher);

    const target = new EventTarget();
    const requests = details<Event>(target, 'tpcloserequest');

    FakeCloseWatcher.latest?.dispatchEvent(new Event('close'));
    FakeCloseWatcher.latest?.dispatchEvent(new Event('close'));

    expect(requests.map(({ type }) => type)).toEqual(['close', 'close']);
    expect(FakeCloseWatcher.live.size).toBe(1);
  });

  it('destroys its watcher with the last listener', () => {
    vi.stubGlobal('CloseWatcher', FakeCloseWatcher);

    const target = new EventTarget();
    const listener = () => undefined;

    target.addEventListener('tpcloserequest', listener);
    target.removeEventListener('tpcloserequest', listener);

    expect(FakeCloseWatcher.live.size).toBe(0);
  });

  it('falls back to an Escape keydown no listener prevented', () => {
    const target = new EventTarget();
    const requests = details<KeyboardEvent>(target, 'tpcloserequest');

    target.dispatchEvent(key('Escape'));
    target.dispatchEvent(key('Escape', true));
    target.dispatchEvent(key('Enter'));

    expect(requests.map(({ key }) => key)).toEqual(['Escape']);
  });
});
