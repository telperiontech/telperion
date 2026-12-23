import { computed, signal } from '@lit-labs/signals';
import { html } from 'lit';

import { SignalLitElement } from './signal-lit-element';
import { signalProperty } from './signal-property';

const finite = (fallback: number) => (value: number | null | undefined) => (Number.isFinite(value) ? value! : fallback);
const settled = () => new Promise(resolve => setTimeout(resolve));

class MeterElement extends SignalLitElement {
  @signalProperty<string>({ attribute: 'long-label', normalize: label => label ?? '' }) label = 'none';
  @signalProperty({ type: Number, normalize: finite(1) }) max = 1;
  @signalProperty({ type: Boolean, reflect: true }) stacked = false;
  @signalProperty<readonly number[]>({ attribute: false, hasChanged: (next, old) => String(next) !== String(old) }) values: readonly number[] = [];
  /** The `accessor` form */
  @signalProperty() accessor unit: string | null = 'px';

  readonly text = computed(() => `${this.label}/${this.max}/${this.stacked}/${this.unit}`);
  readonly changes: PropertyKey[][] = [];

  protected override updated(changed: Map<PropertyKey, unknown>): void {
    this.changes.push([...changed.keys()]);
  }

  protected override render() {
    return html`${this.text.get()}`;
  }
}
customElements.define('test-meter', MeterElement);

describe('signalProperty', () => {
  let element: MeterElement;

  beforeEach(async () => {
    element = document.body.appendChild(new MeterElement());
    await element.updateComplete;
    element.changes.length = 0;
  });

  afterEach(() => element.remove());

  it('starts with the initial value, per element', () => {
    element.label = 'mine';
    expect(element.text.get()).toBe('mine/1/false/px');
    expect(new MeterElement().text.get()).toBe('none/1/false/px');
  });

  it('is followed by a computed at once and by the template in the next update', async () => {
    element.max = 5;
    element.unit = '%';
    expect(element.text.get()).toBe('none/5/false/%');
    await element.updateComplete;
    expect(element.renderRoot.textContent).toBe('none/5/false/%');
    expect(element.changes).toEqual([['max', 'unit']]);
  });

  it('reads attributes and reflects to them', async () => {
    element.setAttribute('max', '7');
    element.setAttribute('unit', 'em');
    element.stacked = true;
    await element.updateComplete;
    expect(element.text.get()).toBe('none/7/true/em');
    expect(element.hasAttribute('stacked')).toBe(true);
  });

  it('normalizes what is written, also by a removed or a wrong attribute', () => {
    element.setAttribute('long-label', 'long');
    expect(element.label).toBe('long');
    element.removeAttribute('long-label');
    expect(element.label).toBe('');
    element.setAttribute('max', 'many');
    expect(element.max).toBe(1);
  });

  it('takes attributes of parsed HTML', () => {
    const { content } = Object.assign(document.createElement('template'), { innerHTML: '<test-meter long-label="a" max="3"></test-meter>' });
    const parsed = document.importNode(content, true).firstElementChild as MeterElement;

    expect(parsed.text.get()).toBe('a/3/false/px');
  });

  it('uses hasChanged for the signal too', async () => {
    const seen = vi.fn();
    const values = [1, 2];

    element.values = values;
    await element.updateComplete;
    element.updateEffect(() => seen(element.values));
    await settled();
    element.values = [1, 2];
    await settled();
    expect(element.values).toBe(values);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('does not make an effect depend on a property it only writes', async () => {
    const source = signal('a');
    const effect = vi.fn(() => {
      element.label = source.get();
    });

    element.updateEffect(effect);
    await settled();
    expect(element.label).toBe('a');
    element.label = 'other';
    await settled();
    expect(effect).toHaveBeenCalledTimes(1);
    expect(element.label).toBe('other');
  });
});
