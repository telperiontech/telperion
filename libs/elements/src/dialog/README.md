# `<tp-dialog>`

A modal dialog whose state is the `open` property, built on the native
[`<dialog>`](https://developer.mozilla.org/docs/Web/HTML/Element/dialog). Set `open` to show it as a
modal (`showModal()`) and clear it to close it. When the user closes it, `open` turns `false` by
itself and `tp-dialog-close` tells you how.

```html
<tp-dialog open label="Delete item">
  <form method="dialog">
    <p>Delete this item?</p>
    <button value="cancel">Cancel</button>
    <button value="confirm">Delete</button>
  </form>
</tp-dialog>
```

## Setup

```ts
import "@telperion/elements/dialog";
```

It is also part of the root `@telperion/elements` import and of the all-in-one IIFE. Standalone
script:

```html
<script src="https://unpkg.com/@telperion/elements/iife/dialog/index.js"></script>
```

## Attributes / properties

| Attribute  | Property   | Type                                 | Default          | Description |
| ---------- | ---------- | ------------------------------------ | ---------------- | ----------- |
| `open`     | `open`     | `boolean`                            | `false`          | Whether the dialog is shown (modal). Reflected. |
| `closedby` | `closedby` | `"any"` \| `"closerequest"` \| `"none"` | `"closerequest"` | How the user can close it; forwarded to the native [`closedby`](https://developer.mozilla.org/docs/Web/HTML/Element/dialog#closedby). |
| `label`    | `label`    | `string`                             | `""`             | Accessible name (`aria-label` of the inner `<dialog>`). `aria-labelledby` cannot reach into the shadow root, so name the dialog here. |

Read-only property: `returnValue`, the native dialog's `returnValue` from the last close.

`closedby`:

- `closerequest` (default): `Esc` (and other close requests) closes it.
- `any`: a click on the backdrop closes it too (light dismiss).
- `none`: only the content (a `form[method=dialog]`) or `open = false` closes it.

`closedby` is a native attribute; in browsers that do not support it yet the browser's default
applies (`Esc` closes, the backdrop does not).

## Events

| Event             | `detail`                  | When |
| ----------------- | ------------------------- | ---- |
| `tp-dialog-close` | `{ returnValue: string }` | The **user** closed the dialog: `Esc`, the backdrop (`closedby="any"`), or a `form[method=dialog]` in its content. `open` is already `false`. Bubbles and crosses shadow roots. |

Setting `open` to `false` from outside closes the dialog **without** the event, so a state that
drives `open` and also listens to `tp-dialog-close` never loops.

`returnValue` is the `value` of the button that submitted a `form[method=dialog]` (a native
`<button>` or a `<tp-button type="submit">`), and `""` when the button has no `value` or the dialog was
dismissed (it is reset each time the dialog opens).

## Focus

Opening the dialog moves the focus into it, as the native `showModal()` does (to an `[autofocus]`
element, else to the first focusable one). Every close, by the user or with `open = false`, gives the
focus back to the element that had it when the dialog opened.

The native dialog does that itself, with one gap: when the focus was inside an `<iframe>` (the
dialog was opened from a frame), Chromium records no previously focused element and leaves the focus
on `body`. `<tp-dialog>` remembers `document.activeElement` on open (the `<iframe>` element in that
case) and, after the close, focuses it again if it is still connected and the focus was left on
`body` or in the closed dialog. When anything else has the focus, it is left there.

## Forms in the dialog

The content is slotted, so it is not a DOM descendant of the inner `<dialog>` and the browser would
not close it for a `method="dialog"` form on its own. `<tp-dialog>` does it instead, the way the
browser closes a native dialog:

- A `form[method=dialog]`, or a submitter with `formmethod="dialog"`, closes the dialog with the
  submitter's `value` as `returnValue`. The submitter is a native `<button>` or a
  [`<tp-button type="submit">`](../button/README.md#the-submitter).
- Native validation runs first: an invalid form is not submitted, so the dialog stays open
  (`formnovalidate` on a Cancel button skips it).
- A `submit` event that is cancelled (`preventDefault()`) leaves the dialog open.
- A form inside a nested `<tp-dialog>` closes only that one.

## Confirm pattern

A confirmation is a dialog with content and one button per answer; there is no separate component.

```html
<tp-dialog id="confirm" label="Delete item">
  <form method="dialog">
    <h3>Delete this item?</h3>
    <p>This cannot be undone.</p>
    <button value="cancel">Cancel</button>
    <button value="confirm" autofocus>Delete</button>
  </form>
</tp-dialog>

<script type="module">
  const dialog = document.getElementById("confirm");

  dialog.addEventListener("tp-dialog-close", event => {
    if (event.detail.returnValue === "confirm") deleteItem();
  });

  document.getElementById("delete").addEventListener("click", () => (dialog.open = true));
</script>
```

## Angular

Bind `open` to a signal and reset the signal on `tp-dialog-close` (add `CUSTOM_ELEMENTS_SCHEMA` to
the component). A writable signal of "what the dialog is about", such as an `actionSignal` from
`@telperion/ng-pack`, works the same way.

```ts
import "@telperion/elements/dialog";

@Component({
  selector: "app-items",
  imports: [FormsModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: "./items.component.html",
})
export class ItemsComponent {
  /** The item the dialog asks about; `null` keeps it closed. */
  readonly removing = signal<Item | null>(null);
  /** Confirmed removals, piped into the delete request (e.g. with `exhaustMap`). */
  readonly removes = new Subject<Item>();
}
```

```html
<button (click)="removing.set(item)">Delete</button>

<tp-dialog label="Delete item" [open]="removing() !== null" (tp-dialog-close)="removing.set(null)">
  <form #form="ngForm" (ngSubmit)="form.valid && removes.next(removing()!)">
    <p>Delete {{ removing()?.name }}?</p>
    <button type="button" (click)="removing.set(null)">Cancel</button>
    <button type="submit">Delete</button>
  </form>
</tp-dialog>
```

Angular's `NgForm` cancels the `submit` event of every form that is not `method="dialog"`, so
here the dialog stays open while the request runs and closes when `removing` is cleared (for
example when the request succeeds). For a plain confirm with no request, use
`<form method="dialog">` and read `$event.detail.returnValue` in `(tp-dialog-close)`.

## Styling

The inner `<dialog>` is the `dialog` part; its backdrop is `::part(dialog)::backdrop`.

```css
tp-dialog.wide {
  --tp-dialog-max-width: 48rem;
}

tp-dialog::part(dialog)::backdrop {
  backdrop-filter: blur(4px);
}
```

| Custom property          | Default                                         |
| ------------------------ | ----------------------------------------------- |
| `--tp-dialog-max-width`  | `32rem` (never wider than the viewport)         |
| `--tp-dialog-padding`    | `1.5rem`                                        |
| `--tp-dialog-border`     | `0`                                             |
| `--tp-dialog-radius`     | `0.5rem`                                        |
| `--tp-dialog-background` | `Canvas`                                        |
| `--tp-dialog-color`      | `CanvasText`                                    |
| `--tp-dialog-shadow`     | `0 1rem 3rem rgb(0 0 0 / 25%)`                  |
| `--tp-dialog-backdrop`   | `rgb(0 0 0 / 40%)`                              |
| `--tp-dialog-duration`   | `150ms` (length of the open/close animation)    |
| `--tp-dialog-easing`     | `ease-out`                                      |
| `--tp-dialog-start-scale`| `0.95` (`1` with `prefers-reduced-motion`)      |
| `--tp-dialog-clip-path`  | `none`                                          |

The host is `display: contents`, so it takes no room in the layout.

## Animation

The dialog fades in and grows from `--tp-dialog-start-scale` when it opens, and fades out and shrinks
back when it closes; its backdrop fades with it. It is plain CSS: transitions on `opacity` and `scale`,
`@starting-style` for the values an opening dialog starts from, and `display` / `overlay` transitioned
with `transition-behavior: allow-discrete`, so a closing dialog stays on screen (in the top layer)
until it has faded out. `open`, the `close` event and the focus return do not wait for it.

With `prefers-reduced-motion: reduce` the dialog does not grow, it only fades. `--tp-dialog-duration:
0s` turns the animation off. Browsers without `@starting-style` (Safari before 17.5, Firefox before
129) show and hide the dialog at once.

```css
/* Slower, from half the size, in a custom shape */
tp-dialog.blob {
  --tp-dialog-duration: 250ms;
  --tp-dialog-easing: cubic-bezier(0.2, 0.8, 0.2, 1);
  --tp-dialog-start-scale: 0.5;
  --tp-dialog-clip-path: circle(70%);
}

/* A keyframe animation of the shape while it is open still goes on the part */
tp-dialog.blob::part(dialog) {
  animation: morph 8s linear infinite;
}
```
