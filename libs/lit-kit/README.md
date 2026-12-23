# @telperion/lit-kit

Building blocks for [Lit](https://lit.dev) elements that keep their state in signals ([`@lit-labs/signals`](https://www.npmjs.com/package/@lit-labs/signals)).

```bash
npm install @telperion/lit-kit lit @lit-labs/signals rxjs
```

| Export | For |
| --- | --- |
| `SignalLitElement` | An element that updates when a signal its template reads changes |
| `ObserveController` | The latest value of an Observable or async iterable, as a signal, while the element is connected |

```ts
import { computed } from '@lit-labs/signals';
import { elementSize } from '@telperion/dom-utils/element/element-size';
import { ObserveController, SignalLitElement } from '@telperion/lit-kit';
import { html } from 'lit';

class PlotElement extends SignalLitElement {
  readonly #size = new ObserveController(this, signal => elementSize(this, { signal }), { width: 0, height: 0 });
  readonly #columns = computed(() => Math.floor(this.#size.get().width / 24));

  protected override render() {
    return html`${this.#columns.get()} columns`;
  }
}
```

## `SignalLitElement`

`SignalWatcher(LitElement)` with a type of its own. The mixin's own type names an interface that `@lit-labs/signals` does not export, so a class exported from a library that builds declaration files cannot extend it directly.

`updateEffect(effect, options?)` runs `effect` after the pending update and again when a signal it reads changes. The element disposes its effects when it disconnects, so start them in `connectedCallback`:

```ts
override connectedCallback(): void {
  super.connectedCallback();
  this.updateEffect(() => this.#surface.draw(this.#scene.get()));
}
```

- `beforeUpdate: true` runs it before the element updates.
- `manualDispose: true` keeps it on disconnect; the returned function disposes it.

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
