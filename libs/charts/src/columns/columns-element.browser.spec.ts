import './columns-element';

import { afterEach, describe, expect, it } from 'vitest';

import { until } from '../testing/until';
import type { ColumnsElement } from './columns-element';

const mount = async (markup: string): Promise<ColumnsElement> => {
  document.body.innerHTML = markup;

  const chart = document.querySelector('tpc-columns') as ColumnsElement;

  await chart.updateComplete;

  return chart;
};
const bars = (chart: ColumnsElement) => [...chart.shadowRoot!.querySelectorAll<SVGPathElement>('svg.engine path')];
const fills = (chart: ColumnsElement) => bars(chart).map(bar => bar.getAttribute('fill'));
const painted = (fill: string | null) => !!fill && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(fill);
const CHART = `
  <tpc-columns currency="EUR" locale="en" label="Partner sales" style="inline-size: 400px">
    <tpc-category label="Acme"></tpc-category>
    <tpc-category label="Globex" long-label="Globex Corporation"></tpc-category>
    <tpc-series name="Invoiced" values="420000 310000"></tpc-series>
    <tpc-series name="Paid" values="400000 250000"></tpc-series>
  </tpc-columns>`;

describe('<tpc-columns>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('style');
  });

  it('draws one bar per value from its children', async () => {
    const chart = await mount(CHART);

    expect((await until(() => bars(chart).length === 4 && bars(chart))).length).toBe(4);
  });

  it('paints the series in the default palette order', async () => {
    const chart = await mount(CHART);
    const [first, second] = await until(() => (fills(chart).every(painted) && fills(chart).length === 4 ? fills(chart) : false));

    expect(first).not.toBe(second);
  });

  it('takes a series colour from CSS, on the series or as the Nth default', async () => {
    document.documentElement.style.setProperty('--tpc-series-default-color-1', 'rgb(1, 2, 3)');

    const chart = await mount(CHART.replace('<tpc-series name="Paid"', '<tpc-series name="Paid" style="--tpc-series-color: rgb(4, 5, 6)"'));
    const read = () => fills(chart).map(fill => fill?.replace(/\s/g, ''));

    await until(() => read().includes('rgb(1,2,3)') && read().includes('rgb(4,5,6)'));
  });

  it('keeps a colour with its series when another goes', async () => {
    const chart = await mount(CHART.replace('name="Paid"', 'name="Paid" style="--tpc-series-color: rgb(4, 5, 6)"'));

    await until(() => fills(chart).length === 4);
    chart.querySelector('tpc-series[name="Invoiced"]')!.remove();
    await until(() => fills(chart).length === 2 && fills(chart).every(fill => fill?.replace(/\s/g, '') === 'rgb(4,5,6)'));
  });

  it('labels the axes with HTML: compact ticks from zero and category names', async () => {
    const chart = await mount(CHART);
    const text = (selector: string) => [...chart.shadowRoot!.querySelectorAll(selector)].map(node => node.textContent?.trim());

    await until(() => text('.value-labels span').length > 1 && text('.category-labels span').length === 2);
    expect(text('.value-labels span')[0]).toBe('€0');
    expect(text('.category-labels span')).toEqual(['Acme', 'Globex']);
  });

  it('has a legend for two series and none for one', async () => {
    const chart = await mount(CHART);

    expect(chart.shadowRoot!.querySelectorAll('.legend li')).toHaveLength(2);
    chart.querySelector('tpc-series[name="Paid"]')!.remove();
    await until(() => chart.shadowRoot!.querySelector('.legend') === null);
  });

  it('gives each category a focus target that says all its values, with one tab stop', async () => {
    const chart = await mount(CHART);
    const targets = await until(() => {
      const found = [...chart.shadowRoot!.querySelectorAll<HTMLElement>('.target')];

      return found.length === 2 && found;
    });

    expect(targets[1]?.getAttribute('aria-label')).toBe('Globex Corporation: Invoiced €3,100.00, Paid €2,500.00');
    expect(targets.map(target => target.tabIndex)).toEqual([0, -1]);
  });

  it('moves the focus with the arrow keys and shows the tooltip for it', async () => {
    const chart = await mount(CHART);
    const target = (index: number) => chart.shadowRoot!.querySelector<HTMLElement>(`[data-index="${index}"]`);
    const tooltip = () => chart.shadowRoot!.querySelector<HTMLElement>('tp-popover')!;

    (await until(() => target(0))).focus();
    await until(() => tooltip().matches(':popover-open'));
    target(0)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await until(() => chart.shadowRoot!.activeElement === target(1));
    await until(() => tooltip().textContent?.includes('Globex Corporation'));
    expect(tooltip().textContent).toContain('€3,100.00');
    target(1)!.blur();
    await until(() => !tooltip().matches(':popover-open'));
  });

  it('opens the tooltip on hover', async () => {
    const chart = await mount(CHART);
    const target = await until(() => chart.shadowRoot!.querySelector<HTMLElement>('[data-index="0"]'));

    target.dispatchEvent(new PointerEvent('pointerenter'));
    await until(() => chart.shadowRoot!.querySelector('tp-popover')!.matches(':popover-open'));
    target.dispatchEvent(new PointerEvent('pointerleave'));
    await until(() => !chart.shadowRoot!.querySelector('tp-popover')!.matches(':popover-open'));
  });

  it('writes its children from the JS API and reads them back', async () => {
    const chart = await mount('<tpc-columns style="inline-size: 400px"></tpc-columns>');

    chart.categories = [{ label: 'Jan' }, { label: 'Feb', longLabel: 'February' }];
    chart.series = [{ name: 'MRR', values: [1, 2], style: { color: 'rgb(7, 8, 9)' } }];

    expect(chart.querySelectorAll('tpc-category')).toHaveLength(2);
    expect(chart.querySelector('tpc-series')!.style.getPropertyValue('--tpc-series-color')).toBe('rgb(7, 8, 9)');
    expect(chart.series).toEqual([{ key: 'MRR', name: 'MRR', values: [1, 2], style: { color: 'rgb(7, 8, 9)' } }]);
    expect(chart.categories[1]).toEqual({ key: 'Feb', label: 'Feb', longLabel: 'February' });
    await until(() => fills(chart).length === 2 && fills(chart).every(fill => fill?.replace(/\s/g, '') === 'rgb(7,8,9)'));
  });

  it('updates children by key and removes the ones that are gone', async () => {
    const chart = await mount('<tpc-columns></tpc-columns>');

    chart.series = [
      { key: 'a', name: 'A', values: [1] },
      { key: 'b', name: 'B', values: [2] },
    ];

    const kept = chart.querySelector('tpc-series');

    chart.series = [{ key: 'a', name: 'A renamed', values: [3] }];
    expect(chart.querySelectorAll('tpc-series')).toHaveLength(1);
    expect(chart.querySelector('tpc-series')).toBe(kept);
    expect(chart.series[0]?.name).toBe('A renamed');
    expect(chart.series[0]?.style).toEqual({});
  });

  it('stacks the series', async () => {
    const chart = await mount(CHART.replace('label="Partner sales"', 'label="Partner sales" stacked'));
    const rounded = () => bars(chart).filter(path => (path.getAttribute('d') ?? '').includes('A')).length;

    // Two stacks, each with one rounded (outer) segment
    await until(() => bars(chart).length === 4 && rounded() === 2);
  });
});
