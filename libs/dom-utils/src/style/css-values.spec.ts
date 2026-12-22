// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cssValues } from './css-values';

/**
 * jsdom has neither the Properties and Values API, transitions, Web Animations nor ResizeObserver, so `CSS.registerProperty` is a spy,
 * computed values come from `values`, and a test fires `transitionend` on the probe itself.
 * The real behaviour is checked in browsers by `browser-checks/css-values`.
 */
const values: Record<string, string> = {};

/** A ResizeObserver whose callback a test calls, as when the probe starts being rendered */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];

  readonly observe = vi.fn();
  readonly disconnect = vi.fn();

  constructor(readonly report: () => void) {
    FakeResizeObserver.instances.push(this);
  }
}

const registerProperty = vi.fn();
/** The probe's running transitions, as `getAnimations()` gives them (jsdom has no Web Animations) */
let running: Animation[] = [];
const probeIn = (host: ParentNode) => host.querySelector<HTMLElement>('[data-tp-css-values]');
const change = (host: ParentNode, name: string, value: string) => {
  values[name] = value;
  probeIn(host)?.dispatchEvent(new Event('transitionend'));
};

describe('cssValues', () => {
  let host: HTMLElement;

  beforeEach(() => {
    host = document.body.appendChild(document.createElement('div'));
    Object.assign(values, { '--a': ' rgb(1, 2, 3)', '--b': 'rgb(4, 5, 6)' });
    registerProperty.mockReset();
    FakeResizeObserver.instances = [];
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    running = [];
    Element.prototype.getAnimations = () => running;
    vi.stubGlobal('CSS', { registerProperty });
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) => values[name] ?? '' }));
  });

  afterEach(() => {
    host.remove();
    vi.unstubAllGlobals();
  });

  it('registers each property as an inherited <color> by default', async () => {
    const colors = cssValues(host, ['--a', '--b']);

    expect(registerProperty.mock.calls).toEqual([
      [{ name: '--a', syntax: '<color>', inherits: true, initialValue: 'transparent' }],
      [{ name: '--b', syntax: '<color>', inherits: true, initialValue: 'transparent' }],
    ]);
    await colors.return();
  });

  it('registers with the given syntax and initial value', async () => {
    const lengths = cssValues(host, ['--a'], { syntax: '<length>', initialValue: '0px' });

    expect(registerProperty).toHaveBeenCalledWith({ name: '--a', syntax: '<length>', inherits: true, initialValue: '0px' });
    await lengths.return();
  });

  it('keeps a property that is already registered', async () => {
    registerProperty.mockImplementation(() => {
      throw new DOMException('already registered', 'InvalidModificationError');
    });

    const colors = cssValues(host, ['--a']);

    expect((await colors.next()).value).toEqual({ '--a': 'rgb(1, 2, 3)' });
    await colors.return();
  });

  it('throws other registration errors', () => {
    registerProperty.mockImplementation(() => {
      throw new DOMException('bad syntax', 'SyntaxError');
    });

    expect(() => cssValues(host, ['--a'])).toThrow('bad syntax');
  });

  it('works without the Properties and Values API', async () => {
    vi.stubGlobal('CSS', undefined);

    const colors = cssValues(host, ['--a']);

    expect((await colors.next()).value).toEqual({ '--a': 'rgb(1, 2, 3)' });
    await colors.return();
  });

  it('yields the values at once, trimmed', async () => {
    const colors = cssValues(host, ['--a', '--b']);

    expect((await colors.next()).value).toEqual({ '--a': 'rgb(1, 2, 3)', '--b': 'rgb(4, 5, 6)' });
    await colors.return();
  });

  it('yields again when a transition of the probe ends with new values', async () => {
    const colors = cssValues(host, ['--a', '--b']);

    await colors.next();

    const next = colors.next();

    change(host, '--b', 'rgb(7, 8, 9)');
    expect((await next).value).toEqual({ '--a': 'rgb(1, 2, 3)', '--b': 'rgb(7, 8, 9)' });
    await colors.return();
  });

  it('skips a transitionend whose values are the ones already given', async () => {
    const colors = cssValues(host, ['--a', '--b']);

    await colors.next();

    const next = colors.next();

    // Both change in one style update: one transitionend per property, the second sees the same values
    values['--b'] = 'rgb(0, 0, 1)';
    change(host, '--a', 'rgb(0, 0, 0)');
    expect((await next).value).toEqual({ '--a': 'rgb(0, 0, 0)', '--b': 'rgb(0, 0, 1)' });

    const after = colors.next();

    change(host, '--b', 'rgb(0, 0, 1)');
    change(host, '--a', 'rgb(9, 9, 9)');
    expect((await after).value).toEqual({ '--a': 'rgb(9, 9, 9)', '--b': 'rgb(0, 0, 1)' });
    await colors.return();
  });

  it('puts an invisible probe with an important 1 ms transition into the host, and leaves the host alone', async () => {
    host.style.transition = 'opacity 200ms';

    const colors = cssValues(host, ['--a', '--b']);
    const probe = probeIn(host)!;

    expect(probe.parentNode).toBe(host);
    expect(probe.getAttribute('aria-hidden')).toBe('true');
    expect(probe.style.getPropertyValue('transition-property')).toBe('--a, --b');
    expect(probe.style.getPropertyValue('transition-duration')).toBe('1ms');
    expect(probe.style.getPropertyPriority('transition-duration')).toBe('important');
    expect(probe.style.getPropertyValue('visibility')).toBe('hidden');
    expect(host.style.transition).toBe('opacity 200ms');
    await colors.return();
  });

  it('reads again when the probe is shown, which runs no transition', async () => {
    const colors = cssValues(host, ['--a']);
    const [observer] = FakeResizeObserver.instances;

    expect(observer.observe).toHaveBeenCalledWith(probeIn(host));
    await colors.next();

    const next = colors.next();

    values['--a'] = 'rgb(9, 9, 9)';
    observer.report();
    expect((await next).value).toEqual({ '--a': 'rgb(9, 9, 9)' });
    await colors.return();
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('skips a read while a transition of the probe runs, whose values are in between', async () => {
    const colors = cssValues(host, ['--a']);
    const [observer] = FakeResizeObserver.instances;

    await colors.next();

    const next = colors.next();

    running = [{} as Animation];
    values['--a'] = 'color(srgb 0.5 0.5 0.5)';
    observer.report();
    running = [];
    change(host, '--a', 'rgb(9, 9, 9)');
    expect((await next).value).toEqual({ '--a': 'rgb(9, 9, 9)' });
    await colors.return();
  });

  it("keeps the probe's transition events from bubbling to the host", async () => {
    const heard = vi.fn();
    const colors = cssValues(host, ['--a']);

    host.addEventListener('transitionend', heard);
    host.addEventListener('transitionrun', heard);
    probeIn(host)!.dispatchEvent(new Event('transitionrun', { bubbles: true }));
    probeIn(host)!.dispatchEvent(new Event('transitionend', { bubbles: true }));

    expect(heard).not.toHaveBeenCalled();
    await colors.return();
  });

  it('works in a shadow root', async () => {
    const root = host.attachShadow({ mode: 'open' });
    const colors = cssValues(root, ['--a']);

    expect(probeIn(root)?.parentNode).toBe(root);
    expect((await colors.next()).value).toEqual({ '--a': 'rgb(1, 2, 3)' });
    await colors.return();
  });

  it('removes the probe on return(), also before the first next()', async () => {
    const colors = cssValues(host, ['--a']);

    expect(probeIn(host)).not.toBeNull();
    await colors.return();
    expect(probeIn(host)).toBeNull();
  });

  it('ends and removes the probe when the signal aborts, even while waiting', async () => {
    const controller = new AbortController();
    const colors = cssValues(host, ['--a'], { signal: controller.signal });

    await colors.next();

    const next = colors.next();

    controller.abort();
    expect(await next).toEqual({ done: true, value: undefined });
    expect(probeIn(host)).toBeNull();
  });

  it('ends on break', async () => {
    for await (const _ of cssValues(host, ['--a'])) break;

    expect(probeIn(host)).toBeNull();
  });
});
