import './sparkline-element';

import { afterEach, describe, expect, it } from 'vitest';

import { until } from '../testing/until';
import type { SparklineElement } from './sparkline-element';

describe('<tpc-sparkline>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('draws a line and its last point, named with the lowest, highest and last value', async () => {
    document.body.innerHTML = '<tpc-sparkline values="12 14 13 18 21" label="Signups" locale="en">21</tpc-sparkline>';

    const sparkline = document.querySelector('tpc-sparkline') as SparklineElement;

    await sparkline.updateComplete;
    await until(() => sparkline.shadowRoot!.querySelector('svg path') && sparkline.shadowRoot!.querySelector('svg circle'));
    expect(sparkline.shadowRoot!.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('Signups: lowest 12, highest 21, last 21');
  });

  it('draws columns', async () => {
    document.body.innerHTML = '<tpc-sparkline kind="columns" values="1 2 3"></tpc-sparkline>';

    const sparkline = document.querySelector('tpc-sparkline') as SparklineElement;

    await until(() => sparkline.shadowRoot!.querySelectorAll('svg path').length === 3);
  });
});
