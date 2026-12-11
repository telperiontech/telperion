## Looping over maps and objects

Angular's `@for` loops over arrays. The `keys`, `values` and `entries` pipes from `@telperion/ng-pack/common` turn a `Map`, a `Set` or a plain object into one, in insertion order (Angular's `keyvalue` sorts). `null` and `undefined` give `[]`.

```html
@for (entry of scores | entries; track entry.key) {
  <li>{{ entry.key }}: {{ entry.value }}</li>
}
```

`times` repeats a block a number of times:

```html
@for (i of rating() | times; track i) {
  <span aria-hidden="true">★</span>
}
```

## Money: `money`

The `money` pipe formats an amount in a currency's minor unit, as payment providers keep money, with the currency's own decimals:

```html
<td>{{ plan.price | money: plan.currency }}</td>  <!-- 1900 EUR: €19.00, 500 JPY: ¥500 -->
```

## Element size: `tngObserveSize`

Observes its host with a `ResizeObserver`. As a template reference it gives signals; as an output it emits on every change. Sizes are logical (inline and block), so they follow the writing mode.

```html
<div tngObserveSize #box="tngObserveSize">{{ box.inlineSize() }} × {{ box.blockSize() }}</div>

<div (tngObserveSize)="layout.next($event)">…</div>
```

## Unless: `*tngUnless`

Renders its template while the bound value is falsy: the inverse of `*ngIf`, with an `else` template.

```html
<p *tngUnless="loading(); else spinner">Ready</p>
```

<!-- demo: templates -->

## Event modifiers

`provideEventModifiersPlugin()` from `@telperion/ng-pack/utils` adds modifiers to event bindings: `pd` calls `preventDefault()`, `sp` calls `stopPropagation()`, and they chain.

```html
<a href="/edit" (click.pd.sp)="edit.next(item)">Edit</a>
```

## Events a template cannot bind

`fromHostEvent()` is the host element's DOM events as an `Observable`. With `outputFromObservable()` it declares an output for an event whose name Angular cannot bind, such as a custom element's `board:item-open`.

```ts
@Directive({ selector: 'app-board' })
export class BoardEvents {
  readonly itemOpen = outputFromObservable(fromHostEvent<CustomEvent<BoardItem>>('board:item-open'));
}
```

## Signals and Observables

`toSignal()` and `toObservable()` from `@telperion/ng-pack/utils` take a plain value, a `Promise`, an `Observable` or a signal, and convert whatever they get. One code path handles every input form, so an option can accept all of them.

```ts
const user = toSignal(fetch('/api/me').then((response) => response.json()));
const messages = toSignal(this.messages$, { initialValue: [] });
```
