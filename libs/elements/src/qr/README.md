# `<tp-qr>`

A QR code for a value (a link, an `otpauth://` URL, …), drawn as SVG: one `<path>` for the dark
modules with `shape-rendering="crispEdges"`, so it stays sharp at any size and its width comes
from CSS.

```html
<tp-qr value="https://example.com/pair?code=123" label="Pairing link"></tp-qr>
<tp-qr value="otpauth://totp/Example:alice?secret=JBSWY3DPEHPK3PXP" label="Authenticator setup code" style="width: 240px"></tp-qr>
```

In Angular (with `CUSTOM_ELEMENTS_SCHEMA`):

```html
<tp-qr [value]="link()" label="Pairing link" (error)="failed($event.detail.error)"></tp-qr>
```

## Setup

```ts
import "@telperion/elements/qr";
```

`<tp-qr>` is **not** part of the root `@telperion/elements` import. The [`qrcode`](https://www.npmjs.com/package/qrcode)
package builds the module matrix (its renderers are not used) and is `import()`ed on the first
non-empty `value`, so bundlers split it into its own chunk and pages that never draw a QR code
never download it.

Standalone script (the encoder is bundled in, since an IIFE cannot code-split):

```html
<script src="https://unpkg.com/@telperion/elements/iife/qr/index.js"></script>
```

## Attributes / properties

| Attribute          | Property          | Type                       | Default | Description |
| ------------------ | ----------------- | -------------------------- | ------- | ----------- |
| `value`            | `value`           | `string`                   | `""`    | The text to encode. Empty draws nothing. |
| `label`            | `label`           | `string`                   | `""`    | Accessible name. When set, the code is one image (`role="img"`, `aria-label`); otherwise it is hidden from assistive technology. |
| `error-correction` | `errorCorrection` | `"L" \| "M" \| "Q" \| "H"` | `"M"`   | How much of the code may be damaged or covered and still scan: ~7%, ~15%, ~25%, ~30%. Higher levels hold less data. |
| `margin`           | `margin`          | `number`                   | `4`     | Quiet zone around the code, in modules. 4 is the minimum the QR spec asks for. |

Changing any of them redraws the code. There is no imperative API.

## Events

| Event   | `detail`            | When |
| ------- | ------------------- | ---- |
| `error` | `{ error: string }` | `value` cannot be encoded (too long for the error correction level), or the encoder failed to load. Nothing is drawn. A `CustomEvent` that does not bubble, like a native `error` event, so it never reaches `window` error handlers. |

The element never throws for a bad value. The limit depends on the content and the level, e.g.
2953 bytes of arbitrary text at `L` but 1273 at `H`.

## Styling

The host is an `inline-block` `10em` wide; set `width` (or `inline-size`) on it like on any
element. The height follows from the square `viewBox`.

| Custom property      | Default | Description |
| -------------------- | ------- | ----------- |
| `--tp-qr-color`      | `black` | Dark modules. |
| `--tp-qr-background` | `white` | Light modules and the quiet zone. |

> Scanners expect dark modules on a light background with strong contrast. Inverted (light on
> dark) or low-contrast colors may not scan; keep the defaults unless you have tested the result.

Part: `svg` (the drawn `<svg>`).
