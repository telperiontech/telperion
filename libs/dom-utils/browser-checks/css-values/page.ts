import './palette.scss';

import { cssValues, type CssValues } from '@telperion/dom-utils/style/css-values';

/**
 * The page the browser checks drive (`run.mjs`), and a small demo: a canvas that draws bars in two
 * palette colours and redraws when the theme changes. The checks read `window.cssValuesCheck`.
 */
type Names = '--chart-1' | '--chart-2';

interface Entry {
  readonly at: number;
  readonly values: CssValues<Names>;
}

const NAMES: readonly Names[] = ['--chart-1', '--chart-2'];
const BARS = [0.4, 0.9, 0.6, 0.75, 0.3, 0.55];
const chart = document.getElementById('chart')!;
const hiddenChart = document.getElementById('hidden-chart')!;
const canvas = chart.querySelector('canvas')!;
const controller = new AbortController();
const log: Entry[] = [];
const hiddenLog: Entry[] = [];
/** Transition events of the custom properties that reached the host (they must not) */
const leaked: string[] = [];

['transitionrun', 'transitionstart', 'transitionend'].forEach(type =>
  chart.addEventListener(type, event => (event as TransitionEvent).propertyName.startsWith('--') && leaked.push(`${type} ${(event as TransitionEvent).propertyName}`)),
);
document.getElementById('toggle')!.addEventListener('click', () => {
  document.documentElement.dataset['theme'] = document.documentElement.dataset['theme'] === 'dark' ? 'light' : 'dark';
});

/** Draws the bars, alternating the two colours */
function draw(context: CanvasRenderingContext2D, values: CssValues<Names>): void {
  const width = context.canvas.width / BARS.length;

  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  BARS.forEach((height, index) => {
    context.fillStyle = values[NAMES[index % NAMES.length]];
    context.fillRect(index * width + 4, context.canvas.height * (1 - height), width - 8, context.canvas.height * height);
  });
}

/** Logs every value an iteration gives, and draws it when there is a context */
async function follow(host: Element, entries: Entry[], context?: CanvasRenderingContext2D): Promise<void> {
  for await (const values of cssValues(host, NAMES, { signal: controller.signal })) {
    entries.push({ at: performance.now(), values });

    if (context) draw(context, values);
  }
}

/** How a canvas takes a colour string: what `fillStyle` reads back, and the pixel it paints */
function onCanvas(value: string): { fillStyle: string; pixel: number[] } {
  const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;

  context.fillStyle = '#123456';
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);

  return { fillStyle: String(context.fillStyle), pixel: [...context.getImageData(0, 0, 1, 1).data] };
}

/** The value of a property on a new element in `host`, read without the probe */
function fresh(host: Element, name: string): string {
  const element = host.appendChild(document.createElement('span'));
  const value = getComputedStyle(element).getPropertyValue(name).trim();

  element.remove();

  return value;
}

/** What `color` on an element gives for a colour string, the other way to normalize it */
function viaColor(value: string): string {
  const element = document.body.appendChild(document.createElement('span'));

  element.style.color = value;

  const color = getComputedStyle(element).color;

  element.remove();

  return color;
}

void follow(chart, log, canvas.getContext('2d')!);
void follow(hiddenChart, hiddenLog);

Object.assign(window, {
  cssValuesCheck: {
    log: () => log,
    hiddenLog: () => hiddenLog,
    leaked: () => leaked,
    raw: () => getComputedStyle(chart).getPropertyValue('--chart-raw').trim(),
    fresh: (name: string) => fresh(chart, name),
    freshHidden: (name: string) => fresh(hiddenChart, name),
    onCanvas,
    viaColor,
    chartPixel: (x: number, y: number) => [...canvas.getContext('2d')!.getImageData(x, y, 1, 1).data],
    setTheme: (theme: string | null) => (theme === null ? delete document.documentElement.dataset['theme'] : (document.documentElement.dataset['theme'] = theme)),
    setBrand: (brand: string | null) => (brand === null ? delete document.documentElement.dataset['brand'] : (document.documentElement.dataset['brand'] = brand)),
    showHidden: () => hiddenChart.classList.remove('hidden'),
    hostTransition: () => {
      const style = getComputedStyle(chart);

      return `${style.transitionProperty} ${style.transitionDuration}`;
    },
    /** Whether the host's own opacity transition still runs */
    hostTransitionRuns: () =>
      new Promise<boolean>(resolve => {
        chart.addEventListener('transitionend', event => event.propertyName === 'opacity' && resolve(true));
        setTimeout(() => resolve(false), 1000);
        chart.style.opacity = chart.style.opacity === '0.5' ? '1' : '0.5';
      }),
    probes: () => document.querySelectorAll('[data-tp-css-values]').length,
    stop: () => controller.abort(),
  },
});
