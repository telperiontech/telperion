# @telperion/dom-utils

[![npm](https://img.shields.io/npm/v/@telperion/dom-utils.svg)](https://www.npmjs.com/package/@telperion/dom-utils)
[![npm](https://img.shields.io/npm/dm/@telperion/dom-utils.svg)](https://www.npmjs.com/package/@telperion/dom-utils)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=dom-utils)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=dom-utils)
[![TypeScript](https://badges.frapsoft.com/typescript/version/typescript-next.svg?v=101)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Lightweight DOM utility helpers for the modern web — tree-shakable, dependency-free, fully typed.

**Documentation:** [open-source.telperion.tr/dom-utils](https://open-source.telperion.tr/dom-utils)

**Part of the [Telperion](https://github.com/telperiontech/telperion) monorepo**

## Installation

```bash
npm install @telperion/dom-utils
# or
yarn add @telperion/dom-utils
# or
pnpm add @telperion/dom-utils
```

## Features

- 🌳 **`getParents`** — Lazily walk up the parent chain of any element
- 🧭 **`documentOrder`**, **`FOCUSABLE_SELECTOR`**, **`TEXT_FIELD_SELECTOR`** — Sort nodes by their place in the document; tell elements that take the focus themselves, and fields the keyboard types into, for components with their own keys
- 👆 **`pressesOutside`** — The presses outside an element, in a `for await` loop: what closes a menu or a `manual` popover
- 🔗 **`linkClicks`** — The clicks on plain links inside an element that would load another page of the app, for content that is not the app's own (a micro frontend, HTML from a server)
- 🙈 **`pageHidden`** — Whether the page is hidden (another tab, a minimized window, a locked phone), as an Observable
- 📱 **`mediaMatches`** — Whether a media query matches, now and after each change, as an Observable
- 🖌️ **`cssValues`** — The resolved values of CSS custom properties (e.g. palette colours for a canvas) at once and on every theme change, heard through a 1 ms transition of a probe element, without polling
- 🌗 **`colorScheme`** and 🌍 **`elementLanguage`** — Whether an element is shown light or dark, and which language it is in, as the page says it there, now and on every change
- 🎨 **`adoptStyles`** / **`adoptDocumentStyles`** — Adopt constructed stylesheets (or Lit `css` results) once into the root an element is in (the document or a shadow root), or into the document, without `<style>` nodes
- 🪞 **`DomClone`** — Deep-clone an element and keep the clone in sync with subsequent mutations (attributes, child nodes, text, inline styles)
- 💾 **`downloadBlob`** — Save a `Blob` the page received (e.g. fetched with a bearer token) as a file download
- 📤 **`fileDelivery`** — Hand a file to the visitor through the share sheet where the browser can, else as a download, knowing beforehand which it will be
- 🔠 **`fitText`** — Wrap a text at the largest font size at which it fits a box, with balanced lines and an ellipsis when it is too long, for text you draw yourself (canvas, SVG, PDF)
- 🖼️ **`renderImage`** — Draw a picture on a canvas and get it as a file, with its web fonts loaded and its letters in the language of the page
- 📜 **`loadScript`** — Load a third-party script on demand, once per address, without an inline snippet
- 🍪 **`expireCookies`** — Expire cookies by name on the host and every parent domain, e.g. an analytics tag's after consent is taken back
- 🏷️ **`headTags`**, **`headHtml`** and **`writeHead`** — The title, canonical, `hreflang`, Open Graph, Twitter card and JSON-LD tags of a page from one definition, as data, as HTML for a build script or a server, or written into the document
- 🗄️ **`IndexedDb`** — IndexedDB with promises, batched `for await` iterations, migrations as an append-only list and changes from every tab; runs in workers too
- 🔁 **Async iterators** — `events`, `mediaDevices`, `userMediaTrack`, `displayMediaTracks`, `audioLevel`, `elementSize`, `anchorPosition` and `meteredConnection` for `for await` loops, ended by an `AbortSignal`, `break` or `return()`
- 🛎️ **Custom events** — `defineEvent` makes events that work like native ones, running their source only while listened; ready ones for scrolling, size changes, pointer drags, close requests and context menus (with a long press on iOS), along logical axes (`block`/`inline`, `start`/`end`)
- ⚓ **`anchorPosition`** — Place a floating element next to its anchor where CSS anchor positioning is missing, with flipping
- 🗄️ **Storage quota and persistence** — `storageUsage`, `storageUsages`, `persistStorage` and `storagePersisted` over `navigator.storage`, in windows, workers and Service Workers
- 🔒 **`WebLock`** — A lock shared by every tab and worker of the origin, held while you are subscribed or while a piece of work runs, e.g. to elect a leader or refresh a session once; with `FakeLocks` for tests
- 📶 **`meteredConnection`** — Whether the visitor likely pays for their traffic (cellular or data saver), as far as the browser says, and every change of it
- 📐 **Iframe auto-sizing** — `IframeAutoSizeClient` / `IframeAutoSizeHost` size an `<iframe>` to its content, over `@telperion/messenger`
- 📦 Tree-shakable imports by topic (`@telperion/dom-utils/media`) or per file (`@telperion/dom-utils/media/audio/audio-level`), see [Entry points](#entry-points)
- 🪶 Runtime dependencies: `tslib`, and the tree-shakable `@telperion/js-utils` (async iterators, `IndexedDb`) and `@telperion/rx-utils` (custom events); `rxjs` is a peer dependency, and only `@telperion/dom-utils/iframe/auto-size` needs `@telperion/messenger` (optional peer dependency)

## Entry points

Every folder is an entry point that exports its files, and every file is one too. The root `@telperion/dom-utils` exports everything except `iframe` (which needs the optional `@telperion/messenger`) and `lock/testing` (for tests). The `event/*-events` files define their events when imported, so they are imported one by one and left out of `event` and the root.

| Entry point | Exports | Files |
| --- | --- | --- |
| `@telperion/dom-utils/element` | `getParents`, `DomClone`, `elementSize`, `elementLanguage`, `anchorPosition`, `placeAnchored`, `documentOrder`, `FOCUSABLE_SELECTOR`, `TEXT_FIELD_SELECTOR` | `element/get-parents`, `element/dom-clone`, `element/element-size`, `element/element-language`, `element/anchor-position` (`/anchor-position`, `/anchor-placement`), `element/document-order`, `element/focusable`, `element/text-field` |
| `@telperion/dom-utils/canvas` | `fitText`, `canvasTextMeasure`, `renderImage` | `canvas/fit-text`, `canvas/canvas-text-measure`, `canvas/render-image` |
| `@telperion/dom-utils/cookie` | `expireCookies` | `cookie/expire-cookies` |
| `@telperion/dom-utils/event` | `events`, `pageHidden`, `pressesOutside`, `linkClicks`, `defineEvent`, `LogicalAxes` | `event/event-iterator`, `event/page-hidden`, `event/presses-outside`, `event/link-clicks`, `event/define-event`, `event/logical-axes`; the events, each imported for its side effect: `event/scroll-events`, `event/size-events`, `event/pointer-drag-events`, `event/close-request-events`, `event/context-menu-events` |
| `@telperion/dom-utils/file` | `downloadBlob`, `fileDelivery` | `file/download-blob`, `file/file-delivery` |
| `@telperion/dom-utils/head` | `headTags`, `headHtml`, `writeHead`, `headUrl` | `head/head-tags`, `head/head-html`, `head/write-head`, `head/head-url`, `head/head-tag`, `head/page-head` |
| `@telperion/dom-utils/indexed-db` | `IndexedDb`, `KeyRange`, `IndexedDbStore`, `IndexedDbIndex`, `IndexedDbTransaction`, `IndexedDbMigration`, the errors | `indexed-db/indexed-db`, `indexed-db/store`, `indexed-db/store-index`, `indexed-db/migration`, `indexed-db/key-range`, `indexed-db/errors`, … |
| `@telperion/dom-utils/lock` | `WebLock`, `WebLocksUnavailableError` | `lock/web-lock`, `lock/errors` |
| `@telperion/dom-utils/lock/testing` | `FakeLocks` | `lock/testing/fake-locks` |
| `@telperion/dom-utils/media` | `mediaDevices`, `userMediaTrack`, `displayMediaTracks`, `displayMediaSupported`, `displayMediaFailure`, `audioLevel` | `media/media-devices`, `media/user-media-track`, `media/display-media-tracks`, `media/display-media-failure`, `media/audio` (`/audio-level`) |
| `@telperion/dom-utils/network` | `meteredConnection` | `network/metered-connection` |
| `@telperion/dom-utils/script` | `loadScript`, `ScriptLoadError` | `script/load-script` |
| `@telperion/dom-utils/storage` | `storageUsage`, `storageUsages`, `persistStorage`, `storagePersisted` | `storage/storage-usage`, `storage/storage-usages`, `storage/storage-persistence` |
| `@telperion/dom-utils/style` | `adoptStyles`, `adoptDocumentStyles`, `colorScheme`, `cssValues`, `mediaMatches` | `style/adopt-styles`, `style/adopt-document-styles`, `style/color-scheme`, `style/css-values`, `style/media-matches` |
| `@telperion/dom-utils/iframe` | `IframeAutoSizeClient`, `IframeAutoSizeHost`, `IFRAME_SIZE_MESSAGE` | `iframe/auto-size` (`/iframe-auto-size-client`, `/iframe-auto-size-host`, `/iframe-size`) |

### Migrating from 2.x

- `rxjs` is a required peer dependency now (it was optional): install it.
- `@telperion/dom-utils/event/events` is `@telperion/dom-utils/event/event-iterator`; `events()` itself and the `event` and root imports are unchanged.

### Migrating from 1.x

2.0 moved every file into a topic folder; the exports are unchanged. Replace the import paths:

| 1.x | 2.x |
| --- | --- |
| `@telperion/dom-utils/get-parents` | `@telperion/dom-utils/element/get-parents` |
| `@telperion/dom-utils/dom-clone` | `@telperion/dom-utils/element/dom-clone` |
| `@telperion/dom-utils/element-size` | `@telperion/dom-utils/element/element-size` |
| `@telperion/dom-utils/anchor-position[/…]` | `@telperion/dom-utils/element/anchor-position[/…]` |
| `@telperion/dom-utils/events` | `@telperion/dom-utils/event/event-iterator` (3.x; `event/events` in 2.x) |
| `@telperion/dom-utils/media-devices` | `@telperion/dom-utils/media/media-devices` |
| `@telperion/dom-utils/user-media-track` | `@telperion/dom-utils/media/user-media-track` |
| `@telperion/dom-utils/audio-level[/audio-level]` | `@telperion/dom-utils/media/audio[/audio-level]` |
| `@telperion/dom-utils/adopt-document-styles` | `@telperion/dom-utils/style/adopt-document-styles` |
| `@telperion/dom-utils/iframe-auto-size[/…]` | `@telperion/dom-utils/iframe/auto-size[/…]` |

## API

### `getParents`

Lazily yields each ancestor of the given element walking up the parent chain. Stops when there is no further `parentElement`.

```typescript
import { getParents } from '@telperion/dom-utils/element/get-parents';

const node = document.querySelector('.deep-child')!;

for (const parent of getParents(node)) {
  console.log(parent.tagName);
}
```

**Signature**

```typescript
function getParents<T extends HTMLElement = HTMLElement>(node: T): Generator<T>;
```

**Parameters**
- `node` — The element to start walking from.

**Returns**
- A `Generator<T>` that yields each ancestor element from closest to furthest.

---

### `documentOrder`, `FOCUSABLE_SELECTOR`, `TEXT_FIELD_SELECTOR`

Small pieces for components that keep a list of elements or handle keys of their own:

- `documentOrder(a, b)` compares two nodes by their place in the document, for `sort`.
- `FOCUSABLE_SELECTOR` matches the elements that take the focus themselves (links, buttons, form fields, `[tabindex]`, editable content). A match may still be disabled or hidden.
- `TEXT_FIELD_SELECTOR` matches the fields the keyboard types into (text-like `<input>`s, `<textarea>`, editable content), whose characters, `Space` and `Home` / `End` a shortcut around them should leave alone.

```typescript
import { documentOrder } from '@telperion/dom-utils/element/document-order';
import { FOCUSABLE_SELECTOR } from '@telperion/dom-utils/element/focusable';
import { TEXT_FIELD_SELECTOR } from '@telperion/dom-utils/element/text-field';

const options = [...registered].sort(documentOrder);
const pressedFocusable = (event.target as Element).closest(FOCUSABLE_SELECTOR) !== null;
const typesText = (event.target as Element).matches(TEXT_FIELD_SELECTOR) && event.key.length === 1;
```

---

### `pressesOutside`

Iterates the pointer presses (`pointerdown`) outside an element. A press on the element, in its shadow tree or on its slotted content is inside. It listens on the document in the capture phase, so a press whose propagation is stopped still counts, and it ends like `events`: on `signal`, `break` or `return()`.

```typescript
import { pressesOutside } from '@telperion/dom-utils/event/presses-outside';

for await (const _ of pressesOutside(menu, { signal })) menu.hidePopover();
```

---

### `linkClicks`

The clicks on plain links (`<a href>`) inside an element that would load another page of the same origin, as an RxJS Observable, so that an app can go there without loading itself again. For content that is not a template of the app: a micro frontend, HTML from a server or an editor.

```typescript
import { linkClicks } from '@telperion/dom-utils/event/link-clicks';

linkClicks(article).subscribe(({ event, url }) => {
  event.preventDefault();
  router.navigate(url.pathname + url.search + url.hash);
});
```

Left to the browser: links to another origin, with a `target` (`_self` asks for a full page load) or with `download`; clicks that open a tab or a window; clicks somebody has handled already, such as the link component of a router. Links in open shadow roots count too.

---

### `colorScheme` and `elementLanguage`

What an element is surrounded by, as RxJS Observables with the current value at once and then every change: the colour scheme it is shown in (what `light-dark()` picks there, so also a choice in the app's settings), and the `lang` of the closest element that has one. For what CSS cannot reach, such as a map or a widget with texts of its own.

```typescript
import { elementLanguage } from '@telperion/dom-utils/element/element-language';
import { colorScheme } from '@telperion/dom-utils/style/color-scheme';

colorScheme(container).subscribe(scheme => map.setStyle(styles[scheme])); // 'light' | 'dark'
elementLanguage(container).subscribe(language => map.setLanguage(language)); // 'en', '' without one
```

---

### `pageHidden`

Whether the page is hidden, now and on every change, as an RxJS Observable: another tab is in front, the window is minimized, the phone is locked. Where there is no document (a server, a worker) it says `false` and ends.

```typescript
import { pageHidden } from '@telperion/dom-utils/event/page-hidden';
import { EMPTY, switchMap, timer } from 'rxjs';

// A clock that only runs while somebody can see it
pageHidden().pipe(switchMap(hidden => (hidden ? EMPTY : timer(0, 1000)))).subscribe(drawClock);
```

---

### `DomClone`

Deep-clones a target element and keeps the clone live: any subsequent mutation on the original — attribute changes (including inline `style`), text / character-data updates, and child node insertions/removals across the whole subtree — is mirrored onto the clone via a single `MutationObserver`.

Sync is one-way (target → clone). Mutations on the clone are not reflected back.

```typescript
import { DomClone } from '@telperion/dom-utils/element/dom-clone';

const target = document.querySelector('#source')!;
const mirror = new DomClone(target);

document.body.appendChild(mirror.clone);

// Any mutation on `target` from now on is reflected on `mirror.clone`:
target.setAttribute('data-state', 'active');
target.style.color = 'tomato';
target.append(document.createElement('span'));

// When you are done:
mirror.disconnect();
```

**Constructor**

```typescript
new DomClone<T extends Element = Element>(target: T, options?: DomCloneOptions);
```

**Options**

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `attributes` | `boolean` | `true` | Mirror attribute additions/changes/removals (covers inline `style`). |
| `childList` | `boolean` | `true` | Mirror child node insertions and removals across the subtree. |
| `characterData` | `boolean` | `true` | Mirror text / character-data changes across the subtree. |

**Members**
- `readonly clone: T` — The deep-cloned, live-synced element. Append it anywhere in the document.
- `disconnect(): void` — Stops mirroring further mutations. Safe to call multiple times.

### `adoptStyles`

Adopts styles into the `adoptedStyleSheets` of a root: the document or a shadow root. Document styles do not reach into a shadow root, so a light-DOM element that may be rendered inside one adopts its rules into the root it is in.

```typescript
import { css } from 'lit';
import { adoptStyles } from '@telperion/dom-utils/style/adopt-styles';

const styles = css`my-icon { display: inline-block; }`;

class MyIcon extends HTMLElement {
  connectedCallback() {
    adoptStyles(this.getRootNode(), styles);
  }
}
```

```typescript
adoptStyles(root: Node, ...styles: AdoptableStyle[]): void;
```

- Takes any node, so `element.getRootNode()` can be passed as it is: a node without stylesheets (the root of a detached tree) is left alone.
- Otherwise works like `adoptDocumentStyles` below: each sheet once, after the ones already adopted; nothing where constructable stylesheets are unavailable.

### `adoptDocumentStyles`

Adopts styles into `document.adoptedStyleSheets` (`adoptStyles(document, …)`). Use it for document-level rules of light-DOM custom elements (or `@property` registrations) instead of appending `<style>` elements.

```typescript
import { css } from 'lit';
import { adoptDocumentStyles } from '@telperion/dom-utils/style/adopt-document-styles';

const styles = css`my-element { display: block; }`;

adoptDocumentStyles(styles);
adoptDocumentStyles(styles); // already adopted: nothing changes
```

```typescript
adoptDocumentStyles(...styles: AdoptableStyle[]): void;

type AdoptableStyle = CSSStyleSheet | { readonly styleSheet?: CSSStyleSheet };
```

- Accepts constructed `CSSStyleSheet`s and anything exposing one as `styleSheet`, such as a Lit `css` result; no Lit dependency.
- Each sheet is adopted once, after the sheets already adopted, however often it is passed.
- Constructed stylesheets add no node to the page and need no Content-Security-Policy `style-src 'unsafe-inline'`.
- Does nothing where constructable stylesheets are unavailable (SSR, jsdom, or a `css` result that gives no sheet).

### `mediaMatches`

Whether a media query matches: the answer now, then each change of it.

```typescript
import { mediaMatches } from '@telperion/dom-utils/style/media-matches';

mediaMatches('(min-width: 64rem)').subscribe(wide => (panel.hidden = !wide));
```

`mediaMatches(query: string, fallback?: boolean): Observable<boolean>` says `fallback` (`false`) and ends where there is no `matchMedia`, such as on a server. Where only the look changes, use `@media` in the CSS.

### `cssValues`

Iterates the resolved values of CSS custom properties as an element sees them, and again whenever they change: a theme switch by an attribute or class on `<html>`, a `prefers-color-scheme` change, a `color-scheme` that flips `light-dark()`. Made for canvas drawing, which cannot read CSS colours itself.

```typescript
import { cssValues } from '@telperion/dom-utils/style/css-values';

// .chart { --chart-1: var(--tp-color-primary-300); --chart-2: var(--tp-color-secondary-700); }
for await (const colors of cssValues(chart, ['--chart-1', '--chart-2'], { signal })) {
  context.fillStyle = colors['--chart-1']; // e.g. 'oklab(0.683 -0.019 -0.080)'
  draw(context);
}
```

```typescript
cssValues<N extends `--${string}`>(
  host: Element | ShadowRoot,
  names: readonly N[],
  options?: { signal?: AbortSignal; syntax?: string; initialValue?: string },
): AsyncGenerator<Readonly<Record<N, string>>, void, undefined>;
```

- **Registered, so resolved.** Each property is registered with `CSS.registerProperty` (`syntax` default `'<color>'`, `initialValue` default `'transparent'`, `inherits: true`). A registered property's computed value is resolved: `var()`, `color-mix()` and `light-dark()` of a `@telperion/palette` runtime palette come back as one colour, which every engine gives as `oklab(…)` for an OKLab mix and which a canvas `fillStyle` takes as it is. An unregistered property gives its raw text (`color-mix(in oklab, #1f5aa6 60%, light-dark(…))`). A property already registered (an earlier call or an `@property` rule) keeps its registration, which must inherit too.
- **Heard through a transition, no polling.** A probe (an empty, invisible, `aria-hidden` 1 px `<span>`, marked `data-tp-css-values`) is appended to `host` with an inline `!important` 1 ms transition on the properties; the browser fires `transitionend` on it when a value changes, and the values are read then.
- **The host is left alone.** The transition is the probe's, not the host's, so the host's own transitions are untouched, and the probe's transition events stop at the probe (capture-phase listeners above it still see them). A page's reduced-motion reset (`* { transition: none !important }`) does not reach the inline `!important` transition, so values keep coming with reduced motion.
- **Hidden hosts.** An element in a `display: none` subtree runs no transitions, and none starts when it is shown: a `ResizeObserver` on the probe (hence 1 px) reads again when it is rendered again. A read while the probe's transition still runs is skipped, since its values are in between then (Firefox gives them as `color(srgb …)`); the transition's end reads the final ones.
- `host` must be able to hold a rendered child: pass the chart element or its shadow root, not the `<canvas>` (its children are not rendered). Selectors such as `:empty` see the probe.
- The first values come at once; only the latest are kept while the loop body runs, and values equal to the last ones are skipped. Aborting `signal`, `break` and `return()` end it at once and remove the probe. As an Observable: `fromAbortable(signal => cssValues(host, names, { signal }))` from `@telperion/rx-utils/from-abortable`.

### `downloadBlob`

Saves a `Blob` as a file download. Use it for a file the page fetched itself, e.g. with a bearer token that a plain link cannot send.

```typescript
import { downloadBlob } from '@telperion/dom-utils/file/download-blob';

const response = await fetch('/api/meetings/42.ics', { headers: { Authorization: `Bearer ${token}` } });

downloadBlob(await response.blob(), 'weekly-sync.ics');
```

```typescript
downloadBlob(blob: Blob, fileName: string): void;
```

- Clicks an `<a download>` that points to an object URL of the blob; the anchor is never added to the document.
- Revokes the object URL on the next task, once the browser has started the download.
- The blob's `type` becomes the download's media type; browsers may replace characters of `fileName` that a file system does not allow.

### `fileDelivery`

Hands a file to the visitor: through the device's share sheet where the browser can share it (the Web Share API), else as a download (`downloadBlob`).

```typescript
import { fileDelivery } from '@telperion/dom-utils/file/file-delivery';

const delivery = fileDelivery(new File([blob], 'invoice.pdf', { type: 'application/pdf' }));

button.textContent = { share: 'Share', download: 'Download' }[delivery.method];
button.addEventListener('click', () => delivery.send());
```

```typescript
fileDelivery(file: File): {
  method: 'share' | 'download';
  send(): Promise<'shared' | 'dismissed' | 'downloaded'>;
};
```

- **Have the file ready before the tap.** The share sheet opens only right after a click or a tap: call `send()` in its handler without awaiting anything first, otherwise it rejects with a `NotAllowedError`.
- Closing the share sheet is no failure: `send()` resolves with `'dismissed'`. It rejects with any other error of the browser.
- A download gives no sign of its end: `'downloaded'` says that it was started.
- Some desktop browsers share files too. To offer a download there as well, call `downloadBlob` from a second button.

### `fitText`

Wraps a text at the largest font size at which it fits a box, for text you place yourself: on a canvas, in an SVG or a PDF. HTML does not need it: CSS wraps and balances (`text-wrap: balance`) and cuts (`line-clamp`) there. `canvasTextMeasure` measures for it with a canvas' 2D context.

```typescript
import { canvasTextMeasure, fitText } from '@telperion/dom-utils/canvas';

const font = (size: number) => `700 ${size}px Inter`;
const box = { width: 900, height: 300, minSize: 32, maxSize: 96, lineHeight: 1.2 };
const { size, lines } = fitText('A long event title', box, canvasTextMeasure(context, font));

context.font = font(size);
context.textBaseline = 'top';
lines.forEach((line, index) => context.fillText(line, 0, index * size * box.lineHeight));
```

```typescript
fitText(
  text: string,
  box: { width: number; height: number; maxSize: number; minSize: number; lineHeight?: number; step?: number },
  measure: (text: string, size: number) => number,
): { size: number; lines: readonly string[]; height: number; truncated: boolean };

canvasTextMeasure(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  font: (size: number) => string,
): (text: string, size: number) => number;
```

- Tries the sizes from `maxSize` down in steps of `step` (default 1), and `minSize` in any case. `lineHeight` is a multiple of the font size (default 1.2).
- The lines are balanced, so that the last one is not a single word.
- The text shrinks before a word is broken. When it is too long at `minSize` too, long words are broken, the end is replaced with an ellipsis and `truncated` is `true`. An emoji or a letter with its accents is never split.
- The lines never exceed the box: one without room for a single line, or for the ellipsis, gets none.
- Lines break at white space, a line break in the text counts as a space, and a no-break space keeps its words together.
- Load the font before measuring (`document.fonts.load(font(size), text)`); until then the browser measures a fallback font. `canvasTextMeasure` leaves the context's own `font` as it was.
- `fitText` itself needs no DOM, so it runs in Node with another measure, e.g. `pdf-lib`'s `(text, size) => font.widthOfTextAtSize(text, size)`.

### `renderImage`

Draws a picture on a canvas and gives it as a `File`, with its text in the right letters.

```typescript
import { renderImage } from '@telperion/dom-utils/canvas';

const file = await renderImage(
  { name: 'invitation.jpg', type: 'image/jpeg', quality: 0.9, width: 1080, height: 1350, fonts: [{ font: '700 96px Inter', text: title }] },
  context => {
    context.font = '700 96px Inter';
    context.fillText(title, 80, 200);
  },
);
```

```typescript
renderImage(
  options: {
    name: string;
    width: number;
    height: number;
    type?: string; // 'image/png' by default
    quality?: number;
    fonts?: readonly { font: string; text: string }[];
  },
  draw: (context: CanvasRenderingContext2D) => void | Promise<void>,
): Promise<File>;
```

- **Fonts first.** A canvas does not wait for a web font, and a font service may split one by script, so that `ğ` or `ş` is in another file than the basic Latin letters. List each font with every character drawn in it; they are loaded before `draw` runs.
- **In the language of the page.** The canvas is in the document while `draw` runs, though not shown. Only there does it know the page's `lang`, which some fonts choose letters by, e.g. an `i` that keeps its dot in Turkish small capitals. A canvas that is not in the document draws the letters of no language in particular, in every browser.
- **The type it says.** A canvas silently gives a PNG for a type the browser cannot write (e.g. WebP in some); `renderImage` rejects instead. It rejects as well when a font cannot be loaded, when `draw` fails and when the canvas is too large to encode.
- Wrap text with `fitText` in `draw`, read the palette's colours with `cssValues`, and hand the file to the visitor with `fileDelivery`.

### `loadScript`

Loads a classic script on demand by adding an async `<script src>` to `<head>`, once per address and document. Use it for third-party scripts that may only load later, e.g. an analytics tag after consent, instead of a tag in `index.html` or an inline snippet (which would need `'unsafe-inline'` in the Content-Security-Policy).

```typescript
import { loadScript } from '@telperion/dom-utils/script/load-script';

await loadScript('https://cdn.example.com/widget.js', { attributes: { crossorigin: 'anonymous' } });
```

```typescript
loadScript(src: string, options?: { document?: Document; attributes?: Record<string, string> }): Promise<HTMLScriptElement>;
```

- Later calls for the same `src` return the first call's promise: the script loads and runs once.
- Rejects with a `ScriptLoadError` (with its `src`) when the network, the server, a Content-Security-Policy or a content blocker stops it. A failed address stays failed.

### `expireCookies`

Expires the cookies whose names match, wherever they may have been set: host-only and for the host and every parent domain (`app.example.com`, `example.com`, `com`), for each path given. `document.cookie` does not tell a cookie's domain or path, so every scope is tried; the browser ignores the ones it would not have allowed.

```typescript
import { expireCookies } from '@telperion/dom-utils/cookie/expire-cookies';

expireCookies(/^_ga(_|$)/); // Google Analytics' `_ga` and `_ga_<id>` cookies
```

```typescript
expireCookies(match: string | RegExp, options?: { document?: Document; paths?: string[] }): string[];
```

- A string matches one name exactly; a `RegExp` matches by pattern. Returns the names that were expired.
- `paths` defaults to `['/']`. `HttpOnly` cookies cannot be seen or removed by scripts.

### `headTags`, `headHtml` and `writeHead`

The tags of a page's `<head>` from one definition: title, description, `robots`, the canonical URL, the page's translations (`hreflang`), Open Graph, Twitter card and schema.org structured data. `headTags` gives them as plain data and needs no document, so it works in a build script and on a server as well.

```typescript
import { headHtml, headTags, writeHead } from '@telperion/dom-utils/head';

const tags = headTags({
  origin: 'https://example.com',
  path: '/en',
  siteName: 'Acme',
  title: 'Acme: tools for makers',
  description: 'Everything a workshop needs.',
  locale: 'en_US',
  alternateLocales: ['tr_TR'],
  alternates: { en: '/en', tr: '/', 'x-default': '/' },
  image: { url: '/og.png', alt: 'A workbench', width: 1200, height: 630 },
});

headHtml(tags); // as HTML, escaped, one tag a line
writeHead(document, tags); // into a document, in a browser or on a server
```

```typescript
headTags(page: PageHead): HeadTag[]; // { tag, attrs, text? }
headHtml(tags: readonly HeadTag[]): string;
writeHead(document: Document, tags: readonly HeadTag[]): void;
headUrl(origin: string, url: string): string; // a path against the origin, an absolute URL as it is
```

- Only what is given gets a tag. Without a `path` there is no canonical URL and no `og:url`, e.g. for one file that serves several addresses. `og:type` is `website` and `twitter:card` depends on the image unless you set them.
- `shareTitle` is the title of a shared link when it differs from the document's, e.g. without the site's name.
- `path` and `alternates` take paths or absolute URLs; the canonical URL loses its query and fragment. List every language in `alternates`, the page's own included.
- `jsonLd` takes a schema.org node or a list; they are joined into one `@graph`, escaped so that no value can end the script.
- `writeHead` updates the elements that are there, adds missing ones and removes those the page has no tag for, so nothing of the page before stays after a navigation. JSON-LD, translations and image sizes are only removed when it wrote them (they carry `data-telperion-seo`), so an app's own in its HTML stay.
- In a template language, loop over the tags. In React: `tags.map(({ tag, attrs, text }, key) => createElement(tag, { key, ...attrs }, text))`. React escapes the text of a script, so give structured data to `dangerouslySetInnerHTML` there; it also warns in development that it spells `hreflang` as `hrefLang`, though the HTML comes out right.
- In Angular, [`@telperion/ng-pack/seo`](../ng-pack/seo/README.md) does this for every route.

### `IndexedDb`

IndexedDB with promises and `for await`: object stores and indexes, batched iterations, transactions over several stores, migrations as an append-only list, and the changes of every tab. It touches neither `window` nor `document`, so it runs in windows, workers and service workers.

```typescript
import { IndexedDb, KeyRange } from '@telperion/dom-utils/indexed-db';

interface Chunk {
  contentId: string;
  index: number;
  lastAccess: number;
  data: Blob;
}

interface AppDb {
  chunks: { key: [contentId: string, index: number]; value: Chunk; indexes: { byLastAccess: number } };
  settings: { key: string; value: unknown };
}

const db = new IndexedDb<AppDb>('my-app', {
  migrations: [
    m => m.createStore('chunks', { keyPath: ['contentId', 'index'] }),
    m => m.store('chunks').createIndex('byLastAccess', 'lastAccess'),
    m => m.createStore('settings'),
  ],
});

const chunks = db.store('chunks', { durability: 'relaxed' }); // a cache: faster writes

await chunks.putAll(received);                                 // one transaction
const have = await chunks.count(KeyRange.prefix(['video-1']));
await chunks.update(chunk => (chunk.lastAccess < weekAgo ? undefined : chunk)); // evict

for await (const chunk of chunks.values({ query: KeyRange.prefix(['video-1']), batchSize: 1, signal })) {
  await send(await chunk.data.arrayBuffer()); // may wait for anything
}

for await (const change of db.changes({ signal })) {
  // { store: 'chunks', type: 'put', keys: [['video-1', 3]] }, from another tab
}
```

- **Opening:** on first use. It fails with `IndexedDbUnavailableError` where there is no IndexedDB or the browser blocks it (private browsing, storage turned off, a sandboxed frame): carry on without the database.
- **Stores and indexes:** `db.store(name)` and `store.index(name)` have `get`, `getKey`, `getAll`, `getAllKeys` and `count`. A store also has `add`, `put`, `putAll`, `delete` (a key or a range), `clear` and `update`. Outside a transaction every call runs in a transaction of its own and resolves once that committed.
- **Iterations:** `values()`, `keys()` and `entries()` read `batchSize` records at a time (100 by default), each batch in a short transaction of its own. The loop may therefore wait for anything between records, but a long walk is not one snapshot. `keys()` never reads the values. Each takes `{ query, direction, batchSize, signal }`.
- **Transactions:** `db.transaction(stores, mode, tx => …)` runs its body in one transaction: one snapshot, all writes or none. The body may only wait for its own requests: the transaction commits as soon as nothing is pending.
- **Changes:** `db.changes()` reports what other instances of the database committed (in this tab, other tabs, frames and workers), over a `BroadcastChannel`; add `own: true` for this instance's own changes. Changes name keys or ranges, never values. Writes made without this class, and those of migrations, are not reported.
- **Files:** values are stored as structured clones. Store files as `Blob`s: the browser keeps them on disk and reads them only when asked, where an `ArrayBuffer` is read into memory with its record (lower `batchSize` for those). A full quota rejects with `IndexedDbQuotaExceededError`: free space and retry.
- **Keys:** `KeyRange.prefix([...])` covers every compound key that starts with the given items. `KeyRange.bounds()` and `KeyRange.fromBounds()` convert between `IDBKeyRange` and plain data.

#### Migrations

The database's version is the number of migration steps. A new database runs every step; an older one runs only the steps it has not run yet. Only ever append to the list: never change or remove a step that was released.

```typescript
const migrations: [IndexedDbMigrationStep, ...IndexedDbMigrationStep[]] = [
  /* 1 */ m => m.createStore('todos', { keyPath: 'id', autoIncrement: true }),
  /* 2 */ m => m.store('todos').createIndex('byDone', 'done'),
  /* 3 */ m => m.update('todos', todo => ({ ...todo, tags: [] })),
  /* 4 */ m => m.renameStore('notes', 'memos'),
];
```

- A step gets `createStore`, `deleteStore`, `renameStore` and `store(name)` (the reads and writes of every store, plus `createIndex` and `deleteIndex`). It sees records untyped, as they were stored by an older version.
- Every step of an upgrade runs in one transaction. A step that throws rolls the whole upgrade back: the database keeps its old version, and calls reject with `IndexedDbMigrationError` (its `version` names the step, its `cause` what the step threw).
- A step may only wait for its own requests: no `fetch` and no timers. Fetch what a migration needs after the database opened.
- When another tab (or a newer release) opens a newer version, this instance closes the database at once so the upgrade can go on. `db.outdated` then resolves, and later calls reject with `IndexedDbOutdatedError`: tell the user to reload. Code that is older than the database gets the same error. `onBlocked` hears when an upgrade waits for tabs that still have the database open.

Test each step: open the database with the steps before it, write data in the old shape, close it, then open it with the whole list and check the result. With [`fake-indexeddb`](https://www.npmjs.com/package/fake-indexeddb) in Node:

```typescript
import 'fake-indexeddb/auto';

it('adds tags to the todos', async () => {
  const name = crypto.randomUUID();
  const before = new IndexedDb(name, { migrations: [migrations[0], migrations[1]] });

  await before.store('todos').put({ title: 'a', done: 0 });
  before.close();

  const after = new IndexedDb(name, { migrations });

  expect(await after.store('todos').getAll()).toEqual([{ id: 1, title: 'a', done: 0, tags: [] }]);
  after.close();
});
```

### Storage quota and persistence

`@telperion/dom-utils/storage` wraps `navigator.storage` for large client-side caches (IndexedDB, the Cache API, OPFS): read how much of the quota the origin uses, to evict before it runs out, and ask the browser not to clear the data under storage pressure.

```typescript
import { persistStorage, storagePersisted, storageUsage, storageUsages } from '@telperion/dom-utils/storage';

const usage = await storageUsage();
// { usage: 250_000_000, quota: 1_000_000_000, free: 750_000_000, percent: 25 } or null

const persistent = await persistStorage(); // true, false or null; Firefox may prompt
const kept = await storagePersisted(); // never prompts

for await (const { percent } of storageUsages({ interval: 60_000, signal })) {
  if (percent > 80) await evictOldestChunks();
}
```

```typescript
storageUsage(): Promise<StorageUsage | null>;
storageUsages(options?: { interval?: number; signal?: AbortSignal }): AsyncGenerator<StorageUsage, void, undefined>;
persistStorage(): Promise<boolean | null>;
storagePersisted(): Promise<boolean | null>;

interface StorageUsage {
  usage: number; // bytes in use
  quota: number; // bytes allowed
  free: number; // quota - usage, never below 0
  percent: number; // 0 to 100
}
```

- **Unavailable API → `null`, not an error.** Where `navigator.storage` or the method is missing (Node, an insecure `http:` context, an old engine), the functions resolve with `null` and `storageUsages` ends without a value. Callers tell "unsupported" from an answer without a `try`/`catch`. A rejection of the browser's own call (e.g. a `SecurityError`) still rejects.
- They read `globalThis.navigator`, never `window` or `document`, so they run in windows, workers and Service Workers. `persist()` exists only in windows: in a worker `persistStorage` resolves with `null`; call it from a page.
- `storageUsages` reads once right away and then `interval` milliseconds (default `30_000`) after the loop asks for the next value; browsers fire no event when usage changes. It follows the [async iterator](#async-iterators) rules: aborting `signal`, `break` and `return()` end it at once and clear the timer.
- Browsers round `usage` and `quota` and may pad `usage`, so treat them as an estimate; a missing number counts as `0`.

### `WebLock`

A [Web Lock](https://developer.mozilla.org/docs/Web/API/Web_Locks_API) of the origin by name, as Observables. Tabs, frames and workers share the names, and the browser frees the lock of a context that is closed or crashes. That elects one leader among tabs, and tells the others when it is gone.

```typescript
import { WebLock } from '@telperion/dom-utils/lock';
import { switchMap } from 'rxjs';

const leader = new WebLock('my-app/leader');

// One tab at a time keeps the connection; the next one takes over when it closes
leader.hold().pipe(switchMap(() => connection$)).subscribe();
```

For work that ends, `run` holds the lock just as long as the work takes:

```typescript
import { WebLock } from '@telperion/dom-utils/lock';
import { fromFetch } from 'rxjs/fetch';

// One tab at a time refreshes the session, also in browsers without Web Locks
new WebLock('my-app/refresh')
  .run(() => fromFetch('/api/session/refresh', { method: 'POST' }), { unavailable: 'run' })
  .subscribe();
```

```typescript
new WebLock(name: string, options?: { locks?: WebLockManager }); // navigator.locks by default

hold(): Observable<void>; // emits when this subscription has the lock, and holds it until unsubscribe
run<T>(work: () => Promise<T> | Observable<T>, options?: { unavailable?: 'error' | 'run' }): Observable<T>; // the work's values, under the lock
free(): Observable<void>; // emits once nobody holds it, then completes
held(): Observable<boolean>; // whether somebody holds it now, then completes
```

- Every subscription is a request of its own, also within one tab. Unsubscribing while it waits leaves the queue.
- **`run` calls `work` once, when it has the lock**, and relays all its values. It lets go when the work completes or errors, or when you unsubscribe; unsubscribing while it waits means the work never starts. The tab that had the lock before may have done the job already, so check that inside the work.
- Return an Observable from `work` when it must stop on unsubscribe: a Promise cannot be cancelled and goes on without the lock. Do not wait for the same lock inside the work: it would wait for itself.
- **`free` waits in the same queue as `hold`:** when another tab waited for the lock before, that one gets it first, and `free` emits only after that one let go too.
- `held` is a snapshot. To do something only while nobody else does, use `hold`.
- **No Web Locks → `WebLocksUnavailableError`** from every method: a page that is not a secure context, Node before 24.5, an old browser. `run` with `unavailable: 'run'` runs the work without the lock instead; every other error, of the work or of the browser (e.g. a `SecurityError`), is passed on and never starts the work again.
- `hold` and `run` also error, with an `AbortError`, when other code takes the lock away with `steal`.

For tests, `FakeLocks` keeps the locks in memory, with contexts that can die as tabs do:

```typescript
import { FakeLocks } from '@telperion/dom-utils/lock/testing';

const locks = new FakeLocks();
const [first, second] = [locks.context(), locks.context()];

new WebLock('leader', { locks: first }).hold().subscribe();
new WebLock('leader', { locks: second }).hold().subscribe(() => console.log('second leads'));

first.die(); // second leads

vi.stubGlobal('navigator', { locks: locks.context() }); // for code that reads the global
```

It supports the modes and `signal`; `ifAvailable` and `steal` reject.

### `defineEvent`

Defines a custom event that works like a native one. `element.addEventListener(type, listener)` receives a
`CustomEvent` whose `detail` is each value of `source(element)`, and the source runs on that element only while
it has listeners for the type:

```typescript
import { defineEvent } from '@telperion/dom-utils/event';
import { filter, fromEvent } from 'rxjs';

defineEvent('tpwheelup', target => fromEvent<WheelEvent>(target, 'wheel').pipe(filter(({ deltaY }) => deltaY < 0)));

const controller = new AbortController();

list.addEventListener('tpwheelup', event => console.log((event as CustomEvent<WheelEvent>).detail), { signal: controller.signal });
controller.abort(); // the last listener left: the wheel listener is removed too
```

- The first listener for the type on a target subscribes `source(target)`, and the last one leaving unsubscribes
  it: removed, `once` after its call, or its `signal` aborted. Other targets and types cost nothing.
- Listeners count as the platform counts them: the same listener with the same `capture` is one.
- The event is dispatched on the target and does not bubble.
- Name it as native events are named, all lowercase, with a prefix of your own (`tpscrolldown`), so it does not
  meet a future native event. `on<type>` properties are not defined.
- The first call wraps `EventTarget.prototype.addEventListener` and `removeEventListener` of the realm (each
  window, iframe and worker has its own) once; other types pass straight through to the platform.
- A source that reports a state per frame can end with
  `auditFrame()` from `@telperion/rx-utils/operators`.

### Ready custom events

Import a group once (for its side effect, e.g. in the app's entry file) and listen as to any native event.
The import also adds the events to `ElementEventMap` (and, where they apply, `DocumentEventMap` and
`WindowEventMap`), so `event.detail` is typed.

```typescript
import '@telperion/dom-utils/event/scroll-events';

list.addEventListener('tpscrollturn', ({ detail }) => toolbar.toggleAttribute('hidden', detail.to === 'end'));
```

Directions follow the element's `writing-mode` and `direction`, as logical CSS properties do: `block` runs
across lines (down in horizontal text, right to left in `vertical-rl`), `inline` along them (right in `ltr`,
left in `rtl`); `start` and `end` are its ends. `LogicalAxes.of(element, x, y)` maps a physical movement the
same way.

| Import | Events | `detail` |
| --- | --- | --- |
| `event/scroll-events` (elements, documents, windows) | `tpscrollblockstart`, `tpscrollblockend`, `tpscrollinlinestart`, `tpscrollinlineend`: scrolling toward that end, once per frame | `ScrollPosition`: `{ block, inline, range: { block, inline } }` |
| | `tpscrollturn`: scrolling along an axis turned toward its other end | `{ axis, from, to, position }` |
| | `tpscrollbegin`, `tpscrollstop`: scrolling began, stopped (`scrollend`, or 150 ms of quiet where the browser has none) | `ScrollPosition` |
| | `tpscrolledge`: scrolling reached the start or the end of an axis (within 1px) | `{ axis, edge, position }` |
| `event/size-events` (elements) | `tpinlinegrow`, `tpinlineshrink`, `tpblockgrow`, `tpblockshrink`: the border-box size along that axis changed | `{ inline, block, previous: { inline, block } }` |
| `event/pointer-drag-events` (elements) | `tppointerdragstart` (past 4px), `tppointerdragmove` (once per frame), `tppointerdragend`, `tppointerdragcancel` | `{ phase, event, x, y, block, inline }`: the distance from where the pointer went down |
| `event/close-request-events` (documents, windows) | `tpcloserequest`: Esc or the Android back gesture, when nothing opened after listening took it | the `close` or `keydown` event |
| `event/context-menu-events` (elements, documents, windows) | `tpcontextmenu`: a right click, the menu key or Shift+F10, or a long press | `{ event, source, path, x, y, prevent() }`: `source` is `pointer`, `touch` or `keyboard`; `path` is what it was on and everything around it; `x` / `y` is where a menu goes, for the keyboard below the focused element |

- A window or a document scrolls its `document.scrollingElement`. Scroll positions count from the start of
  each axis, so `rtl` and vertical pages read the same as `ltr` ones.
- The events of one target share one listener (one `ResizeObserver` per element), and it is removed with the
  last listener.
- Pointer drags follow the primary pointer pressed with the main button, on its window, so it can leave the
  element; no pointer capture is taken. For touch, give the element `touch-action: none` (or `pan-y`, …), or
  the browser scrolls and the drag ends in `tppointerdragcancel`.
- `tpcontextmenu` comes with the browser's own `contextmenu` event. Safari on iOS has none, so there a
  finger that rests for half a second without moving makes it. Call `detail.prevent()` when you show a menu
  of your own: it keeps the browser's menu away and, after a long press, the click that lifting the finger
  would make. To keep the link preview and the text selection of iOS away too, give the element
  `-webkit-touch-callout: none` and `-webkit-user-select: none`.
- `tpcloserequest` uses a `CloseWatcher` of its own where the browser has one, in the platform's close
  stack: dialogs, popovers and watchers opened after it close first. Listen early (at startup), so what opens
  later stays above it. Without `CloseWatcher`, it is an Escape `keydown` on the target that no listener
  before it prevented.

### Async iterators

`events`, `mediaDevices`, `userMediaTrack`, `displayMediaTracks`, `audioLevel`, `elementSize`, `anchorPosition` and `meteredConnection` turn browser APIs into async generators. They share these rules:

- Each takes an optional `{ signal }`. Aborting it ends the iteration at once, even while a `next()` is waiting, and releases what it holds (listeners, observers, tracks).
- `break`, `return()` (also before the first `next()` or while one is pending) and `throw()` release the same way.
- Iterators that report a state keep only the latest value while the loop body runs, and start with the current state.

With RxJS, wrap them in `fromAbortable` from `@telperion/rx-utils/from-abortable`, which aborts on unsubscribe:

```typescript
const devices$ = fromAbortable(signal => mediaDevices({ signal }));
```

#### `events`

Iterates the events of a target. Listening starts at the call, so nothing before the first `next()` is missed. Events are queued in order; with `latestOnly: true` only the last one is kept.

```typescript
import { events } from '@telperion/dom-utils/event/event-iterator';

for await (const event of events<KeyboardEvent>(window, 'keydown', { signal })) {
  if (event.key === 'Escape') break;
}
```

`function events<E extends Event = Event>(target: EventTarget, type: string, options?: { signal?: AbortSignal; latestOnly?: boolean }): AsyncGenerator<E>`

#### `mediaDevices`

The current `navigator.mediaDevices.enumerateDevices()` list first, then the list again after each `devicechange`.

```typescript
import { mediaDevices } from '@telperion/dom-utils/media/media-devices';

for await (const devices of mediaDevices({ signal })) {
  render(devices.filter(device => device.kind === 'videoinput'));
}
```

`function mediaDevices(options?: { signal?: AbortSignal }): AsyncGenerator<MediaDeviceInfo[]>`

#### `userMediaTrack`

Opens one camera or microphone track (`constraints` of one kind, checked by the type), yields it, and ends when the track ends (device unplugged, permission revoked). Abort, `break` and `return()` call `track.stop()`; an abort during the permission prompt stops the track when it arrives. A denied permission rejects the first `next()` with the `getUserMedia` error.

```typescript
import { userMediaTrack } from '@telperion/dom-utils/media/user-media-track';

for await (const track of userMediaTrack({ video: { deviceId: { exact: cameraId } } }, { signal })) {
  video.srcObject = new MediaStream([track]);
}
```

`function userMediaTrack(constraints: UserMediaTrackConstraints, options?: { signal?: AbortSignal }): AsyncGenerator<MediaStreamTrack>`

#### `displayMediaTracks`

Captures a screen, window or tab the user picks (`getDisplayMedia`) and yields its tracks as `{ video, audio }`. `audio` is the tab's or system's sound: `null` unless `constraints.audio` asked for it, the browser gives it for the picked surface and the user ticked it.

```typescript
import { displayMediaSupported, displayMediaTracks } from '@telperion/dom-utils/media/display-media-tracks';

shareButton.hidden = !displayMediaSupported();

shareButton.addEventListener('click', async () => {
  for await (const { video, audio } of displayMediaTracks({ video: true, audio: true }, { signal })) {
    preview.srcObject = new MediaStream([video]);
    sendAudio(audio);
  }
  // here the capture has ended or was stopped
});
```

- The picker opens **at the call**, not at the first `next()`: browsers open it only inside a user gesture, so call it in the click handler itself.
- The tracks come apart, not as a `MediaStream`: each usually goes its own way (e.g. on its own WebRTC sender), and a stream would keep listing a track that has ended. `constraints` are the options of `getDisplayMedia`; the default is video only.
- The video track is the capture. When it ends (the browser's own "Stop sharing", a closed window), the iteration ends and the audio track is stopped. When only the audio track ends, `{ video, audio: null }` is yielded and the capture goes on.
- Abort, `break` and `return()` stop every track, so the browser's sharing bar goes away; an abort while the picker is open stops the capture when it arrives.
- A dismissed picker rejects the first `next()` with the `getDisplayMedia` error (`NotAllowedError`); a browser without screen capture, with a `TypeError`. [`displayMediaFailure`](#displaymediafailure) tells the cases apart.
- `displayMediaSupported()` tells whether the browser has `getDisplayMedia` at all (phone browsers do not), e.g. to hide the share button.

`function displayMediaTracks(constraints?: DisplayMediaStreamOptions, options?: { signal?: AbortSignal }): AsyncGenerator<{ video: MediaStreamTrack; audio: MediaStreamTrack | null }>`

`function displayMediaSupported(): boolean`

#### `displayMediaFailure`

Tells why a `getDisplayMedia` request did not start, from its error, so the page can stay silent when the user dismissed the picker themself and say so when something refused or broke.

```typescript
import { displayMediaFailure } from '@telperion/dom-utils/media/display-media-failure';
import { displayMediaTracks } from '@telperion/dom-utils/media/display-media-tracks';

const messages = { dismissed: '', blocked: 'Screen sharing is blocked here.', failed: 'Screen sharing could not start.' };

shareButton.addEventListener('click', async () => {
  const error = await Array.fromAsync(displayMediaTracks()).then(() => undefined, (reason: unknown) => reason);

  alertBox.textContent = messages[displayMediaFailure(error) ?? 'dismissed'];
});
```

| Result | Meaning | Errors |
| --- | --- | --- |
| `undefined` | Nothing failed | `undefined`, `null` |
| `'dismissed'` | The user closed the picker without picking | Any other `NotAllowedError`: Chromium's "Permission denied by user", "Permission dismissed" and plain "Permission denied", and the one message Firefox and Safari have |
| `'blocked'` | The system, the browser or the page's permissions policy refused | A `NotAllowedError` while the permissions policy disallows `display-capture`, or worded as a refusal by the system, a policy or a kill switch (Chromium: "Permission denied by system", "… disallowed by permissions policy.", "Killswitch on") |
| `'failed'` | Anything else | Every other error: `NotFoundError`, `NotReadableError`, `AbortError`, `InvalidStateError` (no user gesture), `TypeError` (no screen capture, bad constraints), … |

- Browsers reject a dismissed picker and a refusal with the same `NotAllowedError`. The two are told apart by the page's permissions policy and by the wording of the error, which only Chromium varies.
- `policyAllows` is the answer of the permissions policy. By default it is asked from `document.featurePolicy`, which only Chromium has, and is `true` elsewhere. Give it when you know better (e.g. from `navigator.permissions.query({ name: 'display-capture' })`, which Chromium and Safari answer), or in tests.
- **Known limit:** a refusal that comes without a picker and is worded like a dismissal cannot be told apart from one, and reads as `'dismissed'`. That is every refusal in Firefox and Safari (a disallowing permissions policy included, unless `policyAllows` is given), and in Chromium a capture disallowed by an enterprise policy or by the app that embeds the browser.
- Firefox on macOS without the system's screen recording permission rejects with `NotFoundError`, which reads as `'failed'`.

`function displayMediaFailure(error: unknown, options?: { policyAllows?: boolean }): 'dismissed' | 'blocked' | 'failed' | undefined`

#### `audioLevel`

The loudness of an audio track: the RMS of its samples, from 0 (silence) to 1 (full scale), read every `interval` ms (default 100) with a Web Audio `AnalyserNode` over `fftSize` samples (default 512). Only the latest level is kept while the loop body runs.

```typescript
import { audioLevel } from '@telperion/dom-utils/media/audio';

for await (const level of audioLevel(microphone, { signal })) {
  meter.value = level;
}
```

- All measurements share one `AudioContext`: the first opens and resumes it, the last one closes it. Browsers start it only after a user gesture on the page; until then the levels are 0.
- Ends when the track ends. Abort, `break` and `return()` disconnect its nodes; the track is not stopped.
- Chrome feeds a **remote WebRTC track** into Web Audio only while a media element also plays it: attach its stream to an `<audio>` or `<video>` element (muted is enough), or the levels stay 0.
- For speech detection, smooth the levels and add a hold time with `exponentialMovingAverage` and `holdTrue` from `@telperion/rx-utils/operators`.

`function audioLevel(track: MediaStreamTrack, options?: { signal?: AbortSignal; interval?: number; fftSize?: number }): AsyncGenerator<number>`

#### `elementSize`

The size of an element from a `ResizeObserver`: the current size first, then each change.

```typescript
import { elementSize } from '@telperion/dom-utils/element/element-size';

for await (const { width, height } of elementSize(panel, { signal, box: 'content-box' })) {
  console.log(width, height);
}
```

`function elementSize(element: Element, options?: { signal?: AbortSignal; box?: ResizeObserverBoxOptions }): AsyncGenerator<{ width: number; height: number }>` (`box` defaults to `border-box`)

#### `anchorPosition`

Places a floating element next to its anchor, for engines without CSS anchor positioning (Safari before 26, Firefox before 147): the current position first, then a new one whenever either element is resized, anything scrolls or the window is resized. Positions are `left` / `top` values for `position: fixed` (e.g. a popover in the top layer). With `shift: true` the element also stays inside the viewport where neither side has room for it. The anchor may be a place without an element, e.g. the point of a right click: anything with a `getBoundingClientRect()`. The element's own margins still apply and push it away from the anchor edge they face, as with CSS insets.

```typescript
import { anchorPosition } from '@telperion/dom-utils/element/anchor-position';

// Centered below the button: the menu's top edge on the button's bottom edge
const below = { inline: { floating: 'center', anchor: 'center' }, block: { floating: 'start', anchor: 'end' } } as const;

if (!CSS.supports('anchor-name: --a')) {
  for await (const { x, y } of anchorPosition(menu, button, below, { signal })) {
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
  }
}
```

`function anchorPosition(floating: HTMLElement, anchor: Element, placement: AnchorPlacement, options?: { signal?: AbortSignal }): AsyncGenerator<AnchoredPosition>`

- `placement` names, per axis, which point of the floating element (`start` / `center` / `end`) meets which point of the anchor.
- When the placement does not fit in the viewport, it flips like `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline`; `AnchoredPosition.placement` is the one used.
- Horizontal writing modes; a right-to-left `direction` mirrors the inline axis.
- `placeAnchored(layout, placement)` is the pure calculation, for measurements you take yourself.

#### `meteredConnection`

Whether the visitor likely pays for their traffic, from `navigator.connection`: `true` on a cellular connection or with the browser's data saver on, `false` when the browser reports neither. The current state first, then each change of it.

```typescript
import { meteredConnection } from '@telperion/dom-utils/network/metered-connection';

for await (const metered of meteredConnection({ signal })) {
  video.preload = metered ? 'none' : 'auto';
}
```

`function meteredConnection(options?: { signal?: AbortSignal }): AsyncGenerator<boolean | null>`

- **Unavailable API → `null`**, and then the iteration ends: nothing is known and no change will come.
- **A hint, not a guarantee.** Only Chromium-based browsers have the API, and mostly those on mobile devices report the kind of connection; elsewhere only the data saver shows. A laptop on a phone's hotspot does not count as metered.
- It reads `globalThis.navigator`, so it runs in windows, workers and Service Workers.

---

### Iframe auto-sizing

`@telperion/dom-utils/iframe/auto-size` sizes an `<iframe>` to its content. The framed page measures an element with `IframeAutoSizeClient`, and the parent applies the size with `IframeAutoSizeHost`. They talk over `@telperion/messenger/iframe` on the message `SET_SIZE` (`IFRAME_SIZE_MESSAGE`), so either side also works with a hand-written messenger counterpart. Requires `@telperion/messenger` and `rxjs`.

```typescript
// In the framed page
import { IframeAutoSizeClient } from '@telperion/dom-utils/iframe/auto-size';

new IframeAutoSizeClient(document.querySelector('main')!, { channel: 'auth', signal });
```

```typescript
// In the parent page
import { IframeAutoSizeHost } from '@telperion/dom-utils/iframe/auto-size';

const host = new IframeAutoSizeHost(document.querySelector('iframe')!, { channel: 'auth' });
host.terminate(); // stops listening
```

```css
iframe { width: var(--iframe-width, 100%); height: var(--iframe-height, 0); }
```

- `new IframeAutoSizeClient(element?, { channel?, signal?, box? })` — measures with `elementSize` until `signal` aborts. Without an element it only sends what `setSize(size)` gets, e.g. to relay a nested frame's size.
- `new IframeAutoSizeHost(frame, { channel?, apply? })` — `frame` may be the element, a promise or a function of it. Only that frame's messages are applied. The default `apply`, `IframeAutoSizeHost.cssVariables`, sets `--iframe-width` and `--iframe-height` on the frame; pass your own to size it differently or to relay the size: `apply: size => parentClient.setSize(size)`.

## Building

Run `pnpm nx run dom-utils:build` to build the library.

## Running unit tests

Run `pnpm nx run dom-utils:test` to execute the unit tests via [Vitest](https://vitest.dev/).

## Running browser specs

`pnpm nx run dom-utils:test/browser` runs the `*.browser.spec.ts` specs (`cssValues`: resolved colours, canvas,
theme switches, a reduced-motion reset, a hidden host, cleanup) in Chromium with Vitest's browser mode;
`test/browser/firefox` and `test/browser/webkit` run them in Firefox and WebKit.

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](./LICENSE)
