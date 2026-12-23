import './meter-element';

import { afterEach, describe, expect, it } from 'vitest';

import type { MeterElement } from './meter-element';

describe('<tpc-meter>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('is a meter with its value as text', async () => {
    document.body.innerHTML = '<tpc-meter value="72" max="100" label="Storage used" unit="percent" locale="en"></tpc-meter>';

    const meter = document.querySelector('tpc-meter') as MeterElement;

    await meter.updateComplete;

    const role = meter.shadowRoot!.querySelector('[role="meter"]')!;

    expect(role.getAttribute('aria-valuenow')).toBe('72');
    expect(role.getAttribute('aria-valuetext')).toBe('72%');
    expect((meter.shadowRoot!.querySelector('.fill') as HTMLElement).style.inlineSize).toBe('72%');
  });

  it('keeps the fill within the range', async () => {
    document.body.innerHTML = '<tpc-meter value="12000" max="10000" currency="EUR" locale="en"></tpc-meter>';

    const meter = document.querySelector('tpc-meter') as MeterElement;

    await meter.updateComplete;
    expect((meter.shadowRoot!.querySelector('.fill') as HTMLElement).style.inlineSize).toBe('100%');
    expect(meter.shadowRoot!.querySelector('.text')!.textContent).toBe('€120.00');
  });
});
