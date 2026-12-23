import { computed } from '@lit-labs/signals';
import { html } from 'lit';
import { config, EMPTY, type ObservableInput, of, Subject, throwError } from 'rxjs';

import { ObserveController } from './observe-controller';
import { SignalLitElement } from './signal-lit-element';

const source = vi.fn<[AbortSignal], ObservableInput<number>>();

class ValueElement extends SignalLitElement {
  readonly value = new ObserveController(this, source, 0);
  readonly double = computed(() => this.value.get() * 2);

  protected override render() {
    return html`${this.double.get()}`;
  }
}
customElements.define('test-value', ValueElement);

const lastSignal = () => source.mock.lastCall![0];

describe('ObserveController', () => {
  let element: ValueElement;

  beforeEach(() => {
    source.mockReset();
    element = new ValueElement();
  });

  afterEach(() => element.remove());

  it('holds the initial value and starts nothing before the element connects', () => {
    expect(element.value.get()).toBe(0);
    expect(source).not.toHaveBeenCalled();
  });

  it('follows an Observable, in a computed and in the template', async () => {
    const values$ = new Subject<number>();

    source.mockReturnValue(values$);
    document.body.append(element);
    values$.next(2);
    expect(element.double.get()).toBe(4);
    await vi.waitFor(() => expect(element.renderRoot.textContent).toBe('4'));

    values$.next(3);
    await vi.waitFor(() => expect(element.renderRoot.textContent).toBe('6'));
  });

  it('unsubscribes and aborts on disconnect, keeps the value, and starts again on connect', () => {
    const values$ = new Subject<number>();

    source.mockReturnValue(values$);
    document.body.append(element);
    values$.next(2);

    const first = lastSignal();

    expect(first.aborted).toBe(false);
    element.remove();
    expect(first.aborted).toBe(true);
    expect(values$.observed).toBe(false);
    expect(element.value.get()).toBe(2);

    document.body.append(element);
    expect(source).toHaveBeenCalledTimes(2);
    expect(lastSignal().aborted).toBe(false);
    expect(element.value.get()).toBe(2);
    values$.next(5);
    expect(element.value.get()).toBe(5);
  });

  it('follows an async iterable, which the abort ends', async () => {
    const ended = vi.fn();

    source.mockImplementation(async function* (signal) {
      yield 1;
      await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));
      ended();
    });
    document.body.append(element);
    await vi.waitFor(() => expect(element.value.get()).toBe(1));
    expect(ended).not.toHaveBeenCalled();

    element.remove();
    await vi.waitFor(() => expect(ended).toHaveBeenCalledTimes(1));
  });

  it('aborts the signal and keeps the last value when the source ends', () => {
    source.mockReturnValue(of(1, 2));
    document.body.append(element);

    expect(element.value.get()).toBe(2);
    expect(lastSignal().aborted).toBe(true);
  });

  it('creates the source after the render root', () => {
    const roots: unknown[] = [];

    source.mockImplementation(() => {
      roots.push(element.renderRoot);

      return EMPTY;
    });
    document.body.append(element);
    expect(roots).toEqual([expect.any(ShadowRoot)]);
  });

  it('starts right away in an element that is already connected', () => {
    source.mockReturnValue(EMPTY);
    document.body.append(element);

    const late = new ObserveController(element, () => of('now'), '');

    expect(late.get()).toBe('now');
  });

  describe('when the source fails', () => {
    const uncaught = vi.fn();

    beforeEach(() => {
      uncaught.mockReset();
      config.onUnhandledError = uncaught;
    });

    afterEach(() => {
      config.onUnhandledError = null;
    });

    it('keeps the value, reports the error and starts again on the next connect', async () => {
      const error = new Error('lost');

      source.mockReturnValueOnce(throwError(() => error)).mockReturnValueOnce(of(7));
      document.body.append(element);
      expect(element.value.get()).toBe(0);
      await vi.waitFor(() => expect(uncaught).toHaveBeenCalledWith(error));

      element.remove();
      document.body.append(element);
      expect(element.value.get()).toBe(7);
    });

    it('stays quiet about the abort of a disconnect', async () => {
      source.mockImplementation(async function* (signal) {
        yield 1;
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      });
      document.body.append(element);
      await vi.waitFor(() => expect(element.value.get()).toBe(1));
      element.remove();
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(uncaught).not.toHaveBeenCalled();
    });
  });
});
