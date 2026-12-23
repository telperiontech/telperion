import { signal } from '@lit-labs/signals';
import { ReactiveElement } from 'lit';

import { withSignals } from './with-signals';

const count = signal(0);
const settled = () => new Promise(resolve => setTimeout(resolve));

abstract class BaseElement extends ReactiveElement {
  static readonly kind = 'base';
}

class PlainElement extends withSignals(BaseElement) {
  readonly updates: number[] = [];
  readonly automatic = vi.fn();
  readonly manual = vi.fn();
  dispose = () => {};
  disposeManual = () => {};

  override connectedCallback(): void {
    super.connectedCallback();
    this.dispose = this.updateEffect(() => this.automatic(count.get()));
  }

  protected override willUpdate(): void {
    this.updates.push(count.get());
  }
}
customElements.define('test-plain', PlainElement);

describe('withSignals', () => {
  let element: PlainElement;

  beforeEach(async () => {
    count.set(0);
    element = document.body.appendChild(new PlainElement());
    await settled();
  });

  afterEach(() => element.remove());

  it('keeps the statics of the base class and updates on signals read during the update', async () => {
    expect(PlainElement.kind).toBe('base');
    count.set(1);
    await settled();
    expect(element.updates).toEqual([0, 1]);
  });

  it.each([
    ['append', () => document.body.append(element)],
    ['remove and append', () => (element.remove(), document.body.append(element))],
  ])('runs an effect once after a move (%s)', async (_, move) => {
    move();
    await settled();
    element.automatic.mockClear();
    count.set(1);
    await settled();
    expect(element.automatic.mock.calls).toEqual([[1]]);
    expect(element.updates.at(-1)).toBe(1);
  });

  it('disposes its effects on disconnect, except the manual ones', async () => {
    element.disposeManual = element.updateEffect(() => element.manual(count.get()), { manualDispose: true });
    await settled();
    [element.automatic, element.manual].forEach(mock => mock.mockClear());
    element.remove();
    count.set(1);
    await settled();
    expect(element.automatic).not.toHaveBeenCalled();
    expect(element.manual.mock.calls).toEqual([[1]]);

    element.disposeManual();
    count.set(2);
    await settled();
    expect(element.manual).toHaveBeenCalledTimes(1);
  });

  it('lets an effect be disposed early, late and twice', async () => {
    element.automatic.mockClear();
    element.dispose();
    count.set(1);
    await settled();
    expect(element.automatic).not.toHaveBeenCalled();

    element.updateEffect(() => count.get());

    const late = element.updateEffect(() => count.get());

    element.remove();
    await settled();
    expect(() => (late(), element.dispose())).not.toThrow();
  });
});
