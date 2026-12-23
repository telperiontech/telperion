import '../index';

import { afterEach, describe, expect, it } from 'vitest';

import { Surfaces } from '../engine/surface';
import { until } from '../testing/until';
import type { AxisChartElement } from './axis-chart-element';

const MONTHS = `
  <tpc-category label="Jan" long-label="January 2026"></tpc-category>
  <tpc-category label="Feb" long-label="February 2026"></tpc-category>
  <tpc-category label="Mar" long-label="March 2026"></tpc-category>`;
const mount = async (tag: string, attributes = '', style = '', series = '<tpc-series name="MRR" values="980000 1010000 1100000"></tpc-series>'): Promise<AxisChartElement> => {
  document.body.innerHTML = `<${tag} currency="EUR" locale="en" style="inline-size: 360px; ${style}" ${attributes}>${MONTHS}${series}</${tag}>`;

  const chart = document.querySelector(tag) as AxisChartElement;

  await chart.updateComplete;

  return chart;
};
const shadow = (chart: AxisChartElement) => chart.shadowRoot!;
const rgb = (value: string | null | undefined) => (value ?? '').replace(/\s/g, '');

describe('the axis charts', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('style');
  });

  it('<tpc-bars> lays its bars out horizontally, categories on the left', async () => {
    const chart = await mount('tpc-bars');
    const paths = await until(() => {
      const found = [...shadow(chart).querySelectorAll('svg.engine path')];

      return found.length === 3 && found;
    });

    expect(shadow(chart).querySelector('.chart')!.classList.contains('horizontal')).toBe(true);
    expect(paths[0]?.getAttribute('d')).toMatch(/^M0,/);
  });

  it('<tpc-line> draws a 2px line and marks the last point', async () => {
    const chart = await mount('tpc-line');
    const line = await until(() => shadow(chart).querySelector('svg.engine path'));

    expect(line.getAttribute('stroke-width')).toBe('2');
    expect(line.getAttribute('fill')).toBe('none');
    expect(shadow(chart).querySelectorAll('svg.engine circle')).toHaveLength(1);
  });

  it('<tpc-line> shows a crosshair and the active points on focus', async () => {
    const chart = await mount('tpc-line');
    const target = await until(() => shadow(chart).querySelector<HTMLElement>('[data-index="1"]'));

    target.focus();
    await until(() => shadow(chart).querySelector('svg.overlay line') && shadow(chart).querySelectorAll('svg.overlay circle').length === 1);
  });

  it('<tpc-area> fills under its line', async () => {
    const chart = await mount('tpc-area');
    const area = await until(() => shadow(chart).querySelector('svg.engine path[fill-opacity]'));

    expect(Number(area.getAttribute('fill-opacity'))).toBeLessThan(0.5);
  });

  it('derives the gridlines from the text colour, at the chart', async () => {
    const chart = await mount('tpc-columns', '', 'color: rgb(0, 0, 255)');
    const grid = await until(() => {
      const stroke = shadow(chart).querySelector('svg.engine line')?.getAttribute('stroke');

      return stroke && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(stroke) && stroke;
    });

    // 12% of the chart's blue text, resolved: not the page's black, and no currentColor left for the worker
    expect(rgb(grid)).not.toMatch(/currentcolor/i);
    expect(rgb(grid)).toMatch(/^(rgba\(0,0,255,0\.12\)|oklab\(.*\/0\.12\)|color\(.*\/0\.12\))$/);
  });

  it('uses a product token for the gridlines when there is one', async () => {
    document.documentElement.style.setProperty('--tpc-grid', 'rgb(10, 20, 30)');

    const chart = await mount('tpc-columns');

    await until(() => rgb(shadow(chart).querySelector('svg.engine line')?.getAttribute('stroke')) === 'rgb(10,20,30)');
  });

  it('picks the dark step of the palette in a dark color-scheme', async () => {
    const chart = await mount('tpc-columns', '', 'color-scheme: dark');
    const fill = () => rgb(shadow(chart).querySelector('svg.engine path')?.getAttribute('fill'));

    // #338ced, the dark step of the first default colour
    await until(() => fill() === 'rgb(51,140,237)');
  });

  it.runIf(Surfaces.supports('canvas'))('draws with the canvas engine in a worker', async () => {
    const chart = await mount('tpc-columns', 'engine="canvas"');
    const canvas = await until(() => shadow(chart).querySelector<HTMLCanvasElement>('canvas.engine'));
    const copy = new OffscreenCanvas(canvas.clientWidth, canvas.clientHeight).getContext('2d')!;
    const painted = () => {
      copy.clearRect(0, 0, copy.canvas.width, copy.canvas.height);
      copy.drawImage(canvas, 0, 0, copy.canvas.width, copy.canvas.height);

      return copy.getImageData(0, 0, copy.canvas.width, copy.canvas.height).data.some((value, index) => index % 4 === 3 && value > 0);
    };

    expect(shadow(chart).querySelector('svg.engine')).toBeNull();
    // The worker painted into the canvas it was handed
    await until(painted);
    // The focus targets stay in the DOM, whatever the engine
    await until(() => shadow(chart).querySelectorAll('.target').length === 3);
  });

  it.skipIf(Surfaces.supports('canvas'))('draws with SVG where a canvas cannot be handed to a worker', async () => {
    const chart = await mount('tpc-columns', 'engine="canvas"');

    await until(() => shadow(chart).querySelectorAll('svg.engine path').length === 3);
  });
});
