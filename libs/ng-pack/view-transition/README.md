# @telperion/ng-pack/view-transition

Signal writes that run as [view transitions](https://developer.mozilla.org/docs/Web/API/View_Transition_API), in zoneless Angular.

## Motivation

A view transition animates a change of the page: `document.startViewTransition(update)` takes a picture of the page, runs `update`, waits for the promise it returns, takes a picture of the new page and animates between the two. In Angular the update is a signal write, and the new page exists only after Angular has rendered it, so every caller has to write the signal inside the callback, wait for the next render, add the transition's types, and fall back to a plain write where the API is missing. `viewTransitionSignal` does it for every write of a signal.

For navigations, the router has its own view transitions (`withViewTransitions`); [`routeTransitionTypes`](../router/README.md#routetransitiontypes) of `@telperion/ng-pack/router` types them by route.

## `viewTransitionSignal`

Wraps a writable signal. Reading it reads the source; `set` and `update` write to the source inside a view transition that ends when Angular has rendered the new value.

```typescript
import { Component, signal } from '@angular/core';
import { viewTransitionSignal } from '@telperion/ng-pack/view-transition';

@Component({
  selector: 'app-board',
  template: `
    <button (click)="editing.set(!editing())">{{ editing() ? 'Done' : 'Edit' }}</button>
    <main [class.editing]="editing()">…</main>
  `,
})
export class Board {
  readonly editing = viewTransitionSignal(signal(false), {
    types: (_, editing) => [editing ? 'edit' : 'view'],
  });
}
```

```css
/* The layout changes at once; only the picture of the page animates */
:active-view-transition-type(edit)::view-transition-new(root) {
  animation: shrink 250ms ease both;
}

@keyframes shrink {
  from { scale: 1.25; }
}
```

Any writable signal can be the source: a `signal`, a `linkedSignal`, a [storage signal](../storage-signals/README.md) that keeps the value in `localStorage`. Write the source itself for a change that should not animate.

`viewTransitionSignal<T>(source: WritableSignal<T>, options?: ViewTransitionSignalOptions<T>): ViewTransitionSignal<T>`

| Option     | Type                                       | Default    | Description |
| ---------- | ------------------------------------------ | ---------- | ----------- |
| `types`    | `(from: T, to: T) => readonly string[]`    | `() => []` | View transition types of a change, for `:active-view-transition-type(…)`. |
| `injector` | `Injector`                                 | the current one | Outside an injection context. |

`ViewTransitionSignal<T>` is a `Signal<T>` with `set(value)` and `update(fn)`.

## Notes

- **Fallback:** where `document.startViewTransition` is missing (Firefox before 144, the server), a write just writes. Where view transition types are missing (Chrome before 125, Safari before 18.2), the transition runs without types.
- **Timing:** the value changes inside the transition's update callback, a moment after `set`: until then the signal (and the page) shows the old value. The callback ends after Angular's next render (`afterNextRender`).
- A write while a transition runs starts a new one; the browser skips the running animation, and both values are written in order.
- Respect `prefers-reduced-motion` in the styles, e.g. `@media (prefers-reduced-motion: reduce) { ::view-transition-group(*) { animation: none; } }`.
