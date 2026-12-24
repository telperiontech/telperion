import { afterEach, describe, expect, it, vi } from 'vitest';

import { meteredConnection } from './metered-connection';

/** `navigator.connection` with a state the test sets */
class FakeConnection extends EventTarget {
  readonly listening = vi.spyOn(this as EventTarget, 'addEventListener');
  type?: string;
  saveData?: boolean;

  constructor(state: { type?: string; saveData?: boolean } = {}) {
    super();
    Object.assign(this, state);
    vi.stubGlobal('navigator', { connection: this });
  }

  change(state: { type?: string; saveData?: boolean }): void {
    Object.assign(this, state);
    this.dispatchEvent(new Event('change'));
  }

  /** The signal the `change` listener is removed with */
  get listener(): AbortSignal | undefined {
    return (this.listening.mock.calls[0]?.[2] as AddEventListenerOptions | undefined)?.signal;
  }
}

describe('meteredConnection', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [true, { type: 'cellular' }],
    [true, { type: 'wifi', saveData: true }],
    [true, { saveData: true }],
    [false, { type: 'wifi', saveData: false }],
    [false, { saveData: false }],
    [false, {}],
  ])('is %s for %o', async (metered, state) => {
    new FakeConnection(state);

    const states = meteredConnection();

    expect(await states.next()).toEqual({ done: false, value: metered });
    await states.return();
  });

  it('follows the changes, without repeating a state', async () => {
    const connection = new FakeConnection({ type: 'wifi' });
    const states = meteredConnection();

    expect((await states.next()).value).toBe(false);

    const next = states.next();

    connection.change({ type: 'ethernet' });
    await new Promise(resolve => setTimeout(resolve));
    connection.change({ type: 'cellular' });
    expect((await next).value).toBe(true);
    await states.return();
  });

  it('keeps only the latest state while the loop is busy', async () => {
    const connection = new FakeConnection({ type: 'cellular' });
    const states = meteredConnection();

    connection.change({ type: 'wifi' });
    expect((await states.next()).value).toBe(false);

    await states.return();
  });

  it.each([
    ['no connection information', {}],
    ['no navigator', undefined],
  ])('yields null and ends with %s', async (_, navigator) => {
    vi.stubGlobal('navigator', navigator);

    const states = meteredConnection();

    expect(await states.next()).toEqual({ done: false, value: null });
    expect((await states.next()).done).toBe(true);
  });

  it('ends a waiting next() at once when the signal aborts, and removes the listener', async () => {
    const connection = new FakeConnection();
    const controller = new AbortController();
    const states = meteredConnection({ signal: controller.signal });

    await states.next();

    const next = states.next();

    controller.abort();
    expect((await next).done).toBe(true);
    expect(connection.listener?.aborted).toBe(true);
  });

  it('ends without a value with an already aborted signal', async () => {
    new FakeConnection();

    expect((await meteredConnection({ signal: AbortSignal.abort() }).next()).done).toBe(true);
  });

  it('removes the listener on break', async () => {
    const connection = new FakeConnection();

    for await (const _ of meteredConnection()) break;

    expect(connection.listener?.aborted).toBe(true);
  });
});
