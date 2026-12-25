# @telperion/ng-ui

Angular UI element library organized as ng-packagr secondary entry points.

**Documentation:** [open-source.telperion.tr/ng-ui](https://open-source.telperion.tr/ng-ui)

## Installation

```bash
pnpm add @telperion/ng-ui @telperion/ng-pack @telperion/elements
```

Works with **Angular 21 and 22**.

`@telperion/ng-pack` (`^6.23.0`) and `@telperion/elements` (`^9.18.0 || ^10.0.0`) are peer dependencies, so the app
and `ng-ui` share one copy of their injection tokens, directives and custom elements. npm 7+ and pnpm
install them automatically when they are missing.

## Entry points

| Subpath                         | Exports                                  |
| ------------------------------- | ---------------------------------------- |
| `@telperion/ng-ui`              | Library version constant                 |
| `@telperion/ng-ui/form`         | (placeholder for future form-level APIs) |
| `@telperion/ng-ui/pager`        | `PagerComponent` (`tui-pager`): previous / next buttons for a `PagedQuery` of `@telperion/ng-pack/pagination` |
| `@telperion/ng-ui/form/field`   | `FieldComponent`, `CheckFieldComponent`, `CheckGroupComponent`, `ChoiceFieldComponent`, `provideFieldMessages`, `FieldMessagesDirective`, `FieldModule` (also exports `FormsModule` and the directives of `@telperion/ng-pack/forms`: `ValidSubmitDirective`, `ValueChangeDirective`, `ResetOnDirective`, `RejectValueDirective`, `ValidatorsDirective`, `CheckListDirective`, `CheckOptionDirective`, `ModelArrayDirective`, `ModelItemDirective`, `SelectValueAccessorDirective`, `SelectOptionDirective`, `RangeValueAccessorDirective`) |

## Usage

```ts
import { NgModule } from '@angular/core';
import { FieldModule } from '@telperion/ng-ui/form/field';

@NgModule({
  imports: [FieldModule],
})
export class AppModule {}
```

```html
<tui-field label="Email">
  <input type="email" name="email" ngModel required email />
</tui-field>

<!-- Inputs without ngModel opt in to field styling with tui-field-input -->
<tui-field label="Search">
  <input tui-field-input type="search" />
</tui-field>
```

`FieldComponent` is **not** standalone and must be used through `FieldModule`.

### Forms

`FieldModule` also exports `FormsModule` and the directives of `@telperion/ng-pack/forms`, so one
import covers a whole template-driven form. `(tngValidSubmit)` emits the form's value only on a valid
submit; each submit marks every control as touched, so each `<tui-field>` shows its error, and an
invalid one focuses the first invalid control:

```html
<form (tngValidSubmit)="submits.next($event)">
  <tui-field label="Email">
    <input type="email" name="email" ngModel autocomplete="username" required email />
  </tui-field>
  <tui-field label="Password">
    <input type="password" name="password" ngModel autocomplete="current-password" required />
  </tui-field>
  <tp-button type="submit" color="primary">Sign in</tp-button>
</form>
```

A field shows its error once its control is invalid and was edited or touched (left after focusing,
or marked as touched by a submit).

Lists stay in the template too: a `<tui-check-group>` with `ngModel` yields the checked values, and
`tngModelArray` yields rows as an array, so the component receives arrays and converts nothing:

```html
<form (tngValidSubmit)="save.run($event)" [tngResetOn]="save.succeeded" tngResetTo="model">
  <tui-check-group label="Collections" name="collectionIds" [ngModel]="field().collectionIds" required>
    @for (collection of collections(); track collection.id) {
      <tui-check-field [label]="collection.name">
        <input type="checkbox" tngCheckOption [value]="collection.id" />
      </tui-check-field>
    }
  </tui-check-group>

  <div tngModelArray="options" [tngModelArrayItems]="field().options" #options="tngModelArray">
    @for (option of options.items(); track option) {
      <fieldset tngModelItem class="flex gap-2">
        <input type="hidden" name="id" [ngModel]="option.id" />
        <tui-field label="Name"><input name="name" [ngModel]="option.name" required maxlength="60" /></tui-field>
        <tui-check-field label="Archived"><input type="checkbox" name="archived" [ngModel]="option.archived" /></tui-check-field>
      </fieldset>
    }
    <tp-button type="button" (click)="options.add({ id: null, name: '', archived: false })">Add an option</tp-button>
  </div>

  <tp-button type="submit" color="primary">Save</tp-button>
</form>
<!-- (tngValidSubmit) → { collectionIds: ['c1', 'c3'], options: [{ id, name, archived }, …] } -->
```

Errors read as text for `required`, `email`, `minlength`, `maxlength`, `pattern`, `min` and `max`; in
a check group, `required` reads "Choose at least one" and length errors count choices. Set these texts,
in any language, with `provideFieldMessages` (see [./form/field/README.md](./form/field/README.md)). See [`@telperion/ng-pack/forms`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/forms) for the typing of the emitted value.

## Tailwind v4

Components ship pre-compiled with utility classes baked into their templates as
plain strings. To make those utilities visible in your app, your application
must run Tailwind v4 and tell it to scan this package:

```css
/* your-app/styles.css */
@import "tailwindcss";
@source "../node_modules/@telperion/ng-ui/**/*.{mjs,js}";
```

The components count on Tailwind's preflight as well as its utilities: `@import "tailwindcss"` brings both.
The field box and its `bare` mode (`<tui-field bare>`) are utilities, and `bare` leaves the projected control
as preflight resets it (transparent, no margin or native font); without preflight a bare field shows the
browser's own input background and spacing.

## Development

```bash
pnpm nx run ng-ui:build
pnpm nx run ng-ui:test           # TestBed specs (jsdom)
pnpm nx run ng-ui:lint
pnpm nx run osw/ng-ui:serve      # docs and live demos (docs-app/), see docs/OSW-DEVELOPMENT.md
```

The supported Angular versions are set as in [ng-pack](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack#supported-angular-versions).

See also: [./form/README.md](./form/README.md), [./form/field/README.md](./form/field/README.md).

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](https://github.com/telperiontech/telperion/blob/main/libs/ng-ui/LICENSE) © Telperion Technology
