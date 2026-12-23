import { signal } from '@lit-labs/signals';
import { html } from 'lit';

import { SignalLitElement } from './signal-lit-element';

const count = signal(0);

class CounterElement extends SignalLitElement {
  readonly seen: number[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    this.updateEffect(() => this.seen.push(count.get()));
  }

  protected override render() {
    return html`${count.get()}`;
  }
}
customElements.define('test-counter', CounterElement);

describe('SignalLitElement', () => {
  let element: CounterElement;

  beforeEach(async () => {
    count.set(0);
    element = document.body.appendChild(new CounterElement());
    await element.updateComplete;
  });

  afterEach(() => element.remove());

  it('updates when a signal its template reads changes', async () => {
    expect(element.renderRoot.textContent).toBe('0');
    count.set(1);
    await vi.waitFor(() => expect(element.renderRoot.textContent).toBe('1'));
  });

  it('runs effects while connected', async () => {
    await vi.waitFor(() => expect(element.seen).toEqual([0]));
    count.set(1);
    await vi.waitFor(() => expect(element.seen).toEqual([0, 1]));

    element.remove();
    await new Promise(resolve => setTimeout(resolve));
    count.set(2);
    await new Promise(resolve => setTimeout(resolve));
    expect(element.seen).toEqual([0, 1]);
  });
});
