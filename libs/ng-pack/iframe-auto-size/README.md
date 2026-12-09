# @telperion/ng-pack/iframe-auto-size

Directives that size an `<iframe>` to the content of the framed page, built on `IframeAutoSizeHost` and `IframeAutoSizeClient` of `@telperion/dom-utils/iframe/auto-size` (which talk over `@telperion/messenger`).

## In the parent page: `IframeAutoSizeDirective`

```typescript
import { Component } from '@angular/core';
import { IframeAutoSizeDirective } from '@telperion/ng-pack/iframe-auto-size';

@Component({
  imports: [IframeAutoSizeDirective],
  template: `<iframe src="https://auth.example.com/login" tngIframeAutoSize="auth"></iframe>`,
  styles: `iframe { width: var(--iframe-width, 100%); height: var(--iframe-height, 0); }`,
})
export class LoginFrame {}
```

- `tngIframeAutoSize`: the messenger channel (empty for the default channel)
- `tngIframeAutoSizeApply`: optional `(size, frame) => void` instead of writing the `--iframe-width` and `--iframe-height` CSS variables, e.g. to relay the size to the next parent

Listening restarts when an input changes and stops when the directive is destroyed. Only messages from this frame are applied.

## In the framed page: `IframeAutoSizeClientDirective`

```typescript
import { Component } from '@angular/core';
import { IframeAutoSizeClientDirective } from '@telperion/ng-pack/iframe-auto-size';

@Component({
  imports: [IframeAutoSizeClientDirective],
  template: `<section tngIframeAutoSizeClient="auth">…</section>`,
})
export class AuthLayout {}
```

- `tngIframeAutoSizeClient`: the messenger channel (empty for the default channel)
- `tngIframeAutoSizeBox`: the box to measure (`'border-box'` by default)

The element's size is sent to the parent window first and on every change, until the directive is destroyed. Either side also works with the plain classes of `@telperion/dom-utils/iframe/auto-size`, or with any messenger counterpart that uses the `SET_SIZE` message.
