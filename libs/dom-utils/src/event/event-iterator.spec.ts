// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

import { events } from './event-iterator';

const flush = () => new Promise<void>(resolve => setTimeout(resolve));

/** An event target that exposes the signal its listener was added with */
function target() {
  const element = document.createElement('div');
  const add = vi.spyOn(element, 'addEventListener');
  const listenerSignal = () => (add.mock.calls[0]?.[2] as AddEventListenerOptions | undefined)?.signal;
  const fire = (detail: unknown) => element.dispatchEvent(new CustomEvent('ping', { detail }));

  return { element, fire, listenerSignal };
}

const detail = (event: Event) => (event as CustomEvent).detail;

describe('events', () => {
  it('yields events in order', async () => {
    const { element, fire } = target();
    const iterator = events(element, 'ping');

    fire(1);
    fire(2);

    expect(detail((await iterator.next()).value as Event)).toBe(1);
    expect(detail((await iterator.next()).value as Event)).toBe(2);

    const pending = iterator.next();

    fire(3);
    expect(detail((await pending).value as Event)).toBe(3);
    await iterator.return();
  });

  it('listens from the call, before the first next()', async () => {
    const { element, fire } = target();
    const iterator = events(element, 'ping');

    fire('early');

    expect(detail((await iterator.next()).value as Event)).toBe('early');
    await iterator.return();
  });

  it('keeps only the latest event with latestOnly', async () => {
    const { element, fire } = target();
    const iterator = events(element, 'ping', { latestOnly: true });

    fire(1);
    fire(2);
    fire(3);

    expect(detail((await iterator.next()).value as Event)).toBe(3);
    await iterator.return();
  });

  it('ends a pending next() at once when the signal aborts, and removes the listener', async () => {
    const { element, listenerSignal } = target();
    const controller = new AbortController();
    const iterator = events(element, 'ping', { signal: controller.signal });
    const pending = iterator.next();

    controller.abort();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(listenerSignal()?.aborted).toBe(true);
  });

  it('ends at once with an already aborted signal', async () => {
    const { element, fire } = target();
    const iterator = events(element, 'ping', { signal: AbortSignal.abort() });

    fire(1);

    await expect(iterator.next()).resolves.toEqual({ done: true, value: undefined });
  });

  it('removes the listener on break', async () => {
    const { element, fire, listenerSignal } = target();

    setTimeout(() => fire(1));

    for await (const _ of events(element, 'ping')) {
      break;
    }

    expect(listenerSignal()?.aborted).toBe(true);
  });

  it('removes the listener on return() before the first next()', async () => {
    const { element, listenerSignal } = target();

    await events(element, 'ping').return();

    expect(listenerSignal()?.aborted).toBe(true);
  });

  it('ends a pending next() on return()', async () => {
    const { element, listenerSignal } = target();
    const iterator = events(element, 'ping');
    const pending = iterator.next();

    await iterator.return();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(listenerSignal()?.aborted).toBe(true);
  });

  it('does not keep events after it ended', async () => {
    const { element, fire } = target();
    const iterator = events(element, 'ping');

    await iterator.return();
    fire(1);
    await flush();

    await expect(iterator.next()).resolves.toEqual({ done: true, value: undefined });
  });
});
