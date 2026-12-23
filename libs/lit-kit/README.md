# @telperion/lit-kit

Building blocks for [Lit](https://lit.dev) elements that keep their state in signals ([`@lit-labs/signals`](https://www.npmjs.com/package/@lit-labs/signals)).

```bash
npm install @telperion/lit-kit lit @lit-labs/signals rxjs
```

| Export | For |
| --- | --- |
| `SignalLitElement` | An element that updates when a signal its template reads changes |
| `withSignals` | The same for any other element class |
| `signalProperty` | Lit's `@property()` with its value in a signal |
| `ObserveController` | The latest value of an Observable or async iterable, as a signal, while the element is connected |

```ts
import { computed } from '@lit-labs/signals';
import { elementSize } from '@telperion/dom-utils/element/element-size';
import { ObserveController, SignalLitElement, signalProperty } from '@telperion/lit-kit';
import { html } from 'lit';

class PlotElement extends SignalLitElement {
  @signalProperty({ type: Number }) step = 24;

  readonly #size = new ObserveController(this, signal => elementSize(this, { signal }), { width: 0, height: 0 });
  readonly #columns = computed(() => Math.floor(this.#size.get().width / this.step));

  protected override render() {
    return html`${this.#columns.get()} columns`;
  }
}
```

## `SignalLitElement` and `withSignals`

`SignalLitElement` is `withSignals(LitElement)`. Use the function for another base class:

```ts
class OptionElement extends withSignals(ReactiveElement) {}
```

The element updates when a signal read during its update (`willUpdate`, `render`, …) changes. `updateEffect(effect, options?)` runs `effect` after the pending update and again when a signal it reads changes. The element disposes its effects when it disconnects, so start them in `connectedCallback`:

```ts
override connectedCallback(): void {
  super.connectedCallback();
  this.updateEffect(() => this.#surface.draw(this.#scene.get()));
}
```

- `beforeUpdate: true` runs it before the element updates.
- `manualDispose: true` keeps it on disconnect; the returned function disposes it.

Both build on `SignalWatcher` of `@lit-labs/signals` and differ from it in two ways:

- **Published libraries can extend them.** The mixin's type names an interface that its package does not export, so a class that extends it cannot be written into declaration files.
- **Effects end the moment the element disconnects.** `SignalWatcher` waits a microtask and skips it when the element is back by then, so an element moved within the document runs every effect of its `connectedCallback` twice.

## `signalProperty`

Lit's `@property()` with its value in a signal, so that `computed`, effects and other elements follow it. It replaces a private signal with a getter and a setter around it, and an `attributeChangedCallback` that copies an attribute into a signal (which misses values set as properties).

```ts
class MeterElement extends SignalLitElement {
  @signalProperty({ type: Number }) value = 0;
  @signalProperty<string>({ normalize: label => label ?? '' }) label = '';

  readonly #text = computed(() => `${this.label}: ${this.value}`);
}
```

`signalProperty<T>(options?: SignalPropertyOptions<T>): PropertyDecorator`

- **Options** are those of `@property()` without `noAccessor`, and `normalize`: it turns a written value into the one the property holds. A removed attribute writes `null`. The initial value does not go through it.
- **`hasChanged`** also decides whether the signal changes.
- **Writing does not track.** An effect that writes the property does not depend on it.
- **When to keep the getter and setter:** when the property reads as something else than what was written (a key that falls back to the label), or accepts a wider type than it returns.
- **Decorators:** the same as for `@property()`. On fields it needs `experimentalDecorators` and `useDefineForClassFields: false`; on `accessor` it works with both kinds of decorators.
- Tools that read `@property` from the source (a custom elements manifest) do not know this decorator; describe the attribute with `@attr`.

## `ObserveController`

`new ObserveController<T>(host, source: (signal: AbortSignal) => ObservableInput<T>, initial: T)`

- **While connected.** `source` runs on every connect and gets an `AbortSignal` that aborts when the element disconnects. An Observable is unsubscribed as well; an async iterable has to end with the signal.
- **The last value stays** after a disconnect, an end or an error, until the next connect brings a new one.
- **`get()` is tracked** where signals are: in `computed`, in `updateEffect`, and in the `render` of a `SignalLitElement`. The host can be any Lit element, but only one that watches signals updates by itself.
- **The render root is there** when `source` runs, the first render is not. For an element of the template, wait for it:

  ```ts
  new ObserveController(
    this,
    signal => from(this.updateComplete).pipe(switchMap(() => elementSize(this.plot, { signal }))),
    { width: 0, height: 0 },
  );
  ```

- **Errors are not swallowed.** An error of the source is reported as uncaught, as for any RxJS subscription without an error handler. Handle it in the source with `catchError`. An error thrown because of the abort is ignored.
