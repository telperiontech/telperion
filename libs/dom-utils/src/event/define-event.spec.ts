import { Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { defineEvent } from './define-event';

describe('defineEvent', () => {
  /** A newly defined event whose source the test drives: `values` are its values, `subscribed()` whether it runs */
  function source() {
    const values = new Subject<number>();
    const targets: EventTarget[] = [];
    const type = `tptest${Math.random().toString(36).slice(2)}`;

    defineEvent(type, target => {
      targets.push(target);

      return values.asObservable();
    });

    return { type, values, targets, subscribed: () => values.observed };
  }

  afterEach(() => vi.restoreAllMocks());

  it('dispatches each value as a CustomEvent while there is a listener', () => {
    const { type, values } = source();
    const target = new EventTarget();
    const details: number[] = [];

    target.addEventListener(type, event => details.push((event as CustomEvent<number>).detail));
    values.next(1);
    values.next(2);

    expect(details).toEqual([1, 2]);
  });

  it('runs the source only while the target has listeners', () => {
    const { type, subscribed } = source();
    const target = new EventTarget();
    const first = () => undefined;
    const second = () => undefined;

    expect(subscribed()).toBe(false);

    target.addEventListener(type, first);
    target.addEventListener(type, second);
    target.removeEventListener(type, first);

    expect(subscribed()).toBe(true);

    target.removeEventListener(type, second);

    expect(subscribed()).toBe(false);
  });

  it('runs one source per target', () => {
    const { type, targets } = source();
    const [a, b] = [new EventTarget(), new EventTarget()];

    a.addEventListener(type, () => undefined);
    a.addEventListener(type, () => undefined);
    b.addEventListener(type, () => undefined);

    expect(targets).toEqual([a, b]);
  });

  it('counts the same listener and capture once, as the platform does', () => {
    const { type, subscribed } = source();
    const target = new EventTarget();
    const listener = () => undefined;

    target.addEventListener(type, listener);
    target.addEventListener(type, listener);
    target.removeEventListener(type, listener);

    expect(subscribed()).toBe(false);
  });

  it('tells capture and bubble registrations of one listener apart', () => {
    const { type, subscribed } = source();
    const target = new EventTarget();
    const listener = () => undefined;

    target.addEventListener(type, listener, true);
    target.addEventListener(type, listener, { capture: false });
    target.removeEventListener(type, listener, { capture: true });

    expect(subscribed()).toBe(true);

    target.removeEventListener(type, listener);

    expect(subscribed()).toBe(false);
  });

  it('ends a once listener after its call', () => {
    const { type, values, subscribed } = source();
    const target = new EventTarget();
    const details: number[] = [];

    target.addEventListener(type, event => details.push((event as CustomEvent<number>).detail), { once: true });
    values.next(1);
    values.next(2);

    expect(details).toEqual([1]);
    expect(subscribed()).toBe(false);
  });

  it('ends a listener whose signal aborts, and skips one whose signal already did', () => {
    const { type, subscribed } = source();
    const target = new EventTarget();
    const controller = new AbortController();

    target.addEventListener(type, () => undefined, { signal: AbortSignal.abort() });

    expect(subscribed()).toBe(false);

    target.addEventListener(type, () => undefined, { signal: controller.signal });
    controller.abort();

    expect(subscribed()).toBe(false);
  });

  it('does not bubble', () => {
    const { type, values } = source();
    const target = new EventTarget();
    let bubbles: boolean | undefined;

    target.addEventListener(type, event => (bubbles = event.bubbles));
    values.next(1);

    expect(bubbles).toBe(false);
  });

  it('passes other event types straight through', () => {
    const target = new EventTarget();
    const listener = vi.fn();

    target.addEventListener('plain', listener);
    target.dispatchEvent(new Event('plain'));
    target.removeEventListener('plain', listener);
    target.dispatchEvent(new Event('plain'));

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('installs the hook once, however many events are defined', () => {
    const add = EventTarget.prototype.addEventListener;

    defineEvent('tpanother', () => new Subject<never>());

    expect(EventTarget.prototype.addEventListener).toBe(add);
  });

  it('ignores a null listener', () => {
    const { type, subscribed } = source();

    new EventTarget().addEventListener(type, null);

    expect(subscribed()).toBe(false);
  });
});
