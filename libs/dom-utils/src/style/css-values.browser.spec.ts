import '../../testing/css-values-palette.scss';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type CssValues, cssValues } from './css-values';

/**
 * cssValues in a real browser, with a `@telperion/palette` runtime palette whose shades are
 * `color-mix(in oklab, …)` of custom properties and whose ends are `light-dark()` pairs.
 *
 * Vitest's browser mode cannot emulate media features from a spec, so the theme switches here are
 * attributes on <html>; a `prefers-color-scheme` change restyles the same way, through `color-scheme`.
 */
type Names = '--chart-1' | '--chart-2';

const NAMES: readonly Names[] = ['--chart-1', '--chart-2'];
/** Longer than any engine takes to end a 1 ms transition (~30 ms at most in the checks) */
const WAIT = 1000;
const root = document.documentElement;
/** The next values, or `undefined` when none come within {@link WAIT} */
const next = (values: AsyncGenerator<CssValues<Names>>) =>
  Promise.race([values.next().then(result => result.value), new Promise<undefined>(resolve => setTimeout(resolve, WAIT))]);
/** The value of a property on a new element in `host`, read without the probe */
const fresh = (host: Element, name: string) => {
  const element = host.appendChild(document.createElement('span'));
  const value = getComputedStyle(element).getPropertyValue(name).trim();

  element.remove();

  return value;
};
/** What a canvas paints for a colour string, and what `fillStyle` reads back */
const paint = (color: string) => {
  const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;

  context.fillStyle = '#123456';
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);

  return { fillStyle: String(context.fillStyle), pixel: [...context.getImageData(0, 0, 1, 1).data] };
};
/** What `color` on an element gives for a colour string */
const viaColor = (color: string) => {
  const element = document.body.appendChild(document.createElement('span'));

  element.style.color = color;

  const computed = getComputedStyle(element).color;

  element.remove();

  return computed;
};
/** Whether a transition of `property` ends on `element` after `run` */
const transitionEnds = (element: Element, property: string, run: () => void) =>
  new Promise<boolean>(resolve => {
    element.addEventListener('transitionend', event => (event as TransitionEvent).propertyName === property && resolve(true));
    setTimeout(() => resolve(false), WAIT);
    run();
  });

describe('cssValues in a browser', () => {
  let chart: HTMLElement;
  let controller: AbortController;

  beforeEach(() => {
    chart = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'chart' }));
    controller = new AbortController();
  });

  afterEach(() => {
    controller.abort();
    chart.remove();
    ['data-theme', 'data-brand', 'data-reset-motion'].forEach(name => root.removeAttribute(name));
  });

  it('resolves a registered colour of color-mix() and light-dark() to oklab()', async () => {
    const values = cssValues(chart, NAMES, { signal: controller.signal });
    const first = await next(values);

    expect(first?.['--chart-1']).toMatch(/^oklab\(/);
    expect(first?.['--chart-2']).toMatch(/^oklab\(/);
    expect(getComputedStyle(chart).getPropertyValue('--chart-raw').trim()).toMatch(/^color-mix\(in oklab, /);
  });

  it('gives values a canvas paints as the page does, without normalizing', async () => {
    const values = cssValues(chart, NAMES, { signal: controller.signal });
    const color = (await next(values))!['--chart-1'];
    const painted = paint(color);

    expect(painted.fillStyle).not.toBe('#123456');
    expect(painted.pixel).toEqual(paint(viaColor(color)).pixel);
    expect(painted.pixel[3]).toBe(255);
  });

  it('gives the values again when an attribute on <html> switches the theme', async () => {
    const values = cssValues(chart, NAMES, { signal: controller.signal });
    const light = await next(values);

    root.dataset['theme'] = 'dark';

    const dark = await next(values);

    expect(dark).toBeDefined();
    expect(dark?.['--chart-1']).not.toBe(light?.['--chart-1']);
    expect(dark?.['--chart-1']).toBe(fresh(chart, '--chart-1'));
  });

  it('gives the values again when an attribute changes a base colour', async () => {
    const values = cssValues(chart, NAMES, { signal: controller.signal });
    const before = await next(values);

    root.dataset['brand'] = 'alt';

    const after = await next(values);

    expect(after?.['--chart-1']).not.toBe(before?.['--chart-1']);
    expect(after?.['--chart-2']).toBe(before?.['--chart-2']);
  });

  it("keeps working under a page's transition: none !important reset, which stops the host's own transition", async () => {
    const values = cssValues(chart, NAMES, { signal: controller.signal });

    await next(values);
    root.setAttribute('data-reset-motion', '');
    expect(await transitionEnds(chart, 'opacity', () => (chart.style.opacity = '0.5'))).toBe(false);

    root.dataset['theme'] = 'dark';
    expect(await next(values)).toEqual({ '--chart-1': fresh(chart, '--chart-1'), '--chart-2': fresh(chart, '--chart-2') });
  });

  it("leaves the host's own transition alone, and keeps the probe's events from the host", async () => {
    const heard: string[] = [];
    const values = cssValues(chart, NAMES, { signal: controller.signal });

    ['transitionrun', 'transitionstart', 'transitionend'].forEach(type =>
      chart.addEventListener(type, event => heard.push((event as TransitionEvent).propertyName)),
    );
    await next(values);

    expect(getComputedStyle(chart).transitionProperty).toBe('opacity');
    expect(await transitionEnds(chart, 'opacity', () => (chart.style.opacity = '0.5'))).toBe(true);

    root.dataset['theme'] = 'dark';
    await next(values);
    expect(heard.filter(name => name.startsWith('--'))).toEqual([]);
  });

  it('gives the values again when a host that was hidden during a change is shown', async () => {
    chart.classList.add('hidden');

    const values = cssValues(chart, NAMES, { signal: controller.signal });
    const before = await next(values);

    // No transition runs in a display: none subtree, and none starts when it is shown
    root.dataset['theme'] = 'dark';

    const pending = next(values);

    chart.classList.remove('hidden');

    const shown = await pending;

    expect(shown?.['--chart-1']).not.toBe(before?.['--chart-1']);
    expect(shown?.['--chart-1']).toBe(fresh(chart, '--chart-1'));
  });

  it('removes the probe when the signal aborts', async () => {
    const values = cssValues(chart, NAMES, { signal: controller.signal });

    await next(values);
    expect(chart.querySelectorAll('[data-tp-css-values]')).toHaveLength(1);

    controller.abort();
    expect(chart.querySelectorAll('[data-tp-css-values]')).toHaveLength(0);
  });
});
