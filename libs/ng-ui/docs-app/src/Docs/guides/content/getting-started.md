## Install

```sh
pnpm add @telperion/ng-ui @telperion/ng-pack @telperion/elements
```

`@telperion/ng-pack` and `@telperion/elements` are peer dependencies, so the app and ng-ui share one copy of their injection tokens, form directives and custom elements. The other peers are `@angular/core`, `@angular/common`, `@angular/forms` and `rxjs`.

Each part is a secondary entry point, imported from its own path:

| Import path | What it holds |
| --- | --- |
| `@telperion/ng-ui/form/field` | `FieldModule` and the fields: `tui-field`, `tui-check-field`, `tui-check-group`, `tui-choice-field` |
| `@telperion/ng-ui/pager` | `PagerComponent` (`tui-pager`) |

## Let Tailwind v4 see the classes

The components ship compiled, with Tailwind utility classes written into their templates. Your app runs Tailwind v4 and scans the package, so those utilities end up in your stylesheet:

```css
/* src/styles.css */
@import "tailwindcss";
@source "../node_modules/@telperion/ng-ui/**/*.{mjs,js}";
```

Angular's application builder runs Tailwind v4 through PostCSS; a `.postcssrc.json` next to `angular.json` turns it on:

```json
{ "plugins": { "@tailwindcss/postcss": {} } }
```

## Give it your colours

The components use the theme colours `primary`, `secondary`, `danger` and `neutral` (as `border-neutral`, `outline-secondary`, `bg-danger`, …), and for text the shades `neutral-600`, `secondary-700` and `danger-600`. Define them in your theme, by hand or with [`@telperion/palette`](https://www.npmjs.com/package/@telperion/palette), which writes every shade; see [Theming](./theming) for the rest.

```css
@theme {
  --color-primary: #2563eb;
  --color-secondary: #7c3aed;
  --color-danger: #ef4444;
  --color-neutral: #737373;
  --color-secondary-700: #5b21b6;
  --color-danger-600: #dc2626;
  --color-neutral-600: #525252;
}
```

## A first field

`FieldModule` brings the fields, `FormsModule` and the form directives of `@telperion/ng-pack/forms` in one import:

```ts
import { Component } from '@angular/core';
import { FieldModule } from '@telperion/ng-ui/form/field';

@Component({
  selector: 'app-newsletter',
  imports: [FieldModule],
  template: `
    <form (tngValidSubmit)="subscribes.next($event)">
      <tui-field label="Email" hint="One mail a month">
        <input type="email" name="email" ngModel required email />
      </tui-field>
      <button type="submit">Subscribe</button>
    </form>
  `,
})
export class Newsletter {
  protected readonly subscribes = new Subject<{ email: string }>();
}
```

The field reads `required` and `email` from the control: it marks the label with `*`, and shows "Please enter a valid email address" under the input once it was edited or touched.
