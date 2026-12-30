# Telperion Technology Open Source Libraries

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT) [![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![GitHub](https://img.shields.io/github/stars/telperiontech/telperion?style=social)](https://github.com/telperiontech/telperion)
[![Twitter Follow](https://img.shields.io/twitter/follow/telperion?style=social)](https://twitter.com/telperion)
[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-db61a2?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/telperiontech)

**A collection of high-quality, framework-independent utilities and tools for modern web development.**

[Website](https://telperion.tr) • [Documentation](https://open-source.telperion.tr) • [npm](https://www.npmjs.com/org/telperion) • [GitHub](https://github.com/telperiontech)

</div>

---

## 📦 Overview

Telperion is a comprehensive monorepo containing battle-tested libraries, utilities, and tools designed to simplify modern web development. From JavaScript utilities to Docker-based infrastructure tools, each package is crafted with performance, type safety, and developer experience in mind.

## 🎯 Key Features

- 🚀 **High Performance**: Optimized for speed and efficiency
- 📘 **TypeScript First**: Full TypeScript support with comprehensive type definitions
- 🌲 **Tree-shakeable**: Import only what you need
- 🔧 **Zero Dependencies**: Most packages have no external dependencies
- 🧪 **Well Tested**: High test coverage across all packages
- 📚 **Extensively Documented**: Comprehensive documentation and examples
- 🎨 **Framework Agnostic**: Works with any framework or vanilla JavaScript

## 📚 Libraries

### JavaScript & TypeScript Utilities

#### [@telperion/js-utils](https://github.com/telperiontech/telperion/tree/main/libs/js-utils)
[![npm](https://img.shields.io/npm/v/@telperion/js-utils.svg)](https://www.npmjs.com/package/@telperion/js-utils)
[![npm](https://img.shields.io/npm/dm/@telperion/js-utils.svg)](https://www.npmjs.com/package/@telperion/js-utils)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=js-utils)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=js-utils)

The swiss army knife of JavaScript utilities. A comprehensive collection of 50+ utility functions for arrays, objects, promises, strings, and more. Features include array manipulation, deep cloning, promise chains, debouncing, and smart type guards.

**Highlights**: Array utilities, Promise helpers, Object manipulation, String operations, Function utilities

#### [@telperion/extra-ts-types](https://www.npmjs.com/package/@telperion/extra-ts-types)
[![npm](https://img.shields.io/npm/v/@telperion/extra-ts-types.svg)](https://www.npmjs.com/package/@telperion/extra-ts-types)

Advanced TypeScript utility types for sophisticated type manipulations. Includes types like `PartialSome`, `DeepestValue`, `Join`, `Tail`, and more for working with complex type scenarios.

**Highlights**: Deep object navigation, Tuple manipulation, Constructor types, Partial utilities

#### [@telperion/ts-utils](https://www.npmjs.com/package/@telperion/ts-utils)
[![npm](https://img.shields.io/npm/v/@telperion/ts-utils.svg)](https://www.npmjs.com/package/@telperion/ts-utils)

Decorators and helpers for TypeScript classes, built on top of `@telperion/js-utils`. Includes `FifoPromise`, a method decorator that queues async calls first in first out.

**Highlights**: Method decorators, Promise queues, Timeouts

---

### Web & DOM Utilities

#### [@telperion/dom-utils](libs/dom-utils)
[![npm](https://img.shields.io/npm/v/@telperion/dom-utils.svg)](https://www.npmjs.com/package/@telperion/dom-utils)
[![npm](https://img.shields.io/npm/dm/@telperion/dom-utils.svg)](https://www.npmjs.com/package/@telperion/dom-utils)

Utility functions for DOM manipulation and browser APIs. Simplifies common DOM operations with a modern, type-safe API.

**Highlights**: DOM manipulation, Browser API helpers, Event handling

#### [@telperion/elements](libs/elements)
[![npm](https://img.shields.io/npm/v/@telperion/elements.svg)](https://www.npmjs.com/package/@telperion/elements)
[![Build Status](https://github.com/telperiontech/telperion/actions/workflows/elements.publish.yml/badge.svg)](https://github.com/telperiontech/telperion/actions/workflows/elements.publish.yml)
[![npm](https://img.shields.io/npm/dm/@telperion/elements.svg)](https://www.npmjs.com/package/@telperion/elements)

Collection of custom web components built with Lit. Features a Material Symbols icon element, a complete client-side routing solution with declarative components for SPAs, a framework-independent drag-and-drop system with extended events, smart drop zones, drag handles, and multiple dragging strategies, a `<details>` grouping element with FIFO open caps, declarative summary markers, and marker-only toggling, a popover element built on the native Popover API and CSS Anchor Positioning with declarative `position` shorthands and automatic edge-flipping (no JS positioning loop), a form-associated `<tp-select>` selectbox with single/multi-select via `max` (`1`, integer, or `infinite`), FIFO eviction, a `min` floor that blocks user-driven deselection, slotted trigger/panel customization, a live `<tp-selected-content>` mirror that works across shadow DOM boundaries, and palette-driven selection highlight via the shared shade-mixer system, and a form-associated `<tp-button>` button (solid/outline/ghost/text variants, `type="submit" | "reset"`, tab-selectable, palette-driven color via the shared shade-mixer system).

**Sub-modules:**
- **icon**: `<tp-icon>` icon element supporting three families &mdash; Material Symbols (all four variable-font axes: `filled`, `grade`, `weight`, `optical-size`; three variants: outlined/round/sharp), Simple Icons brand icons (`family="simple-icons" slug="facebook"`) loaded on demand from `cdn.simpleicons.org`, and theSVG (`family="thesvg" slug="google" variant="wordmark"`) multi-color brand icons from `thesvg.org`. Each remote family lives in its own shared `<svg>` sprite. Light-DOM rendering and auto-rotating Google Fonts CSS API URLs (self-host friendly)
- **router**: Client-side routing with router, route definitions, outlets, navigation links, and global configuration with support for multiple history strategies and reactive updates
- **drag-drop**: Drag-and-drop web components with extended drag-drop events, smart drop zones, drag handles, and multiple dragging strategies
- **details-set**: `<tp-details-set>` groups native `<details>` elements with a `max-open-items` FIFO cap and a `min-open-items` minimum, stacked or side by side (`orientation="block" | "inline"`), declarative `<template summary-marker index="…">` markers cloned into every summary, and a `toggle-on="summary" | "marker"` attribute (per-element overridable) for marker-only disclosure
- **popover**: `<tp-popover>` framework-agnostic popover built on the native Popover API and CSS Anchor Positioning. Auto-applies the `popover` attribute, resolves its anchor from a `target` querySelector (or `parentElement`), and is positioned **entirely in CSS** via `anchor()`. Declarative `position` syntax with shorthands (`center / top`, `start`, `top to bottom`, …) and automatic edge-flipping via `position-try-fallbacks` &mdash; no JS positioning loop. Optional `click` / `hover` triggers, and `focus-on-open` to move the focus into the popover when it opens
- **select**: `<tp-select>` form-associated selectbox built on `<tp-popover>` with `<tp-option>` items and a live `<tp-selected-content>` mirror. Single-select by default; multi-select via `max` (positive integer with FIFO eviction, or `infinite` for unbounded) plus a `min` floor that blocks user-driven deselection below the limit. Full `<form>` integration via `ElementInternals` (`name`, `disabled`, `required`, validity, reset/restore). Slots for `button` (custom trigger) and `popover` (replace the option list while keeping `<tp-option>`s registered in context). Selection state is signal-backed and propagates across nested shadow DOM boundaries via `@lit/context`. Selection highlight is palette-driven via the shared shade-mixer (`color` + `shade` 0&ndash;1000)
- **button**: `<tp-button>` form-associated button with `solid` / `outline` / `ghost` / `text` variants and `type="button" | "submit" | "reset"`. Tab-selectable, activates on `Space` / `Enter`, calls `form.requestSubmit()` / `form.reset()` like a native button, announces `role="button"` via `ElementInternals`, and toggles `aria-disabled` and tab-order on `disabled`; `pressed` makes it a toggle button (`aria-pressed` through `ElementInternals`). Palette-driven color via the shared shade-mixer (`color` + `shade` 0&ndash;1000)

**Highlights**: Material Symbols icons, Variable-font axes, Router components, Client-side routing, URLPattern matching, Signal-based reactivity, Drag & drop, Web Components, Drop zone validation, Details accordion, Summary markers, Popover API, CSS Anchor Positioning, Form-associated selectbox, Multi-select, Form-associated button, Cross-framework compatibility

#### [@telperion/charts](libs/charts)
[![npm](https://img.shields.io/npm/v/@telperion/charts.svg)](https://www.npmjs.com/package/@telperion/charts)

Opinionated, accessible chart elements built with Lit: columns, bars, lines, areas, sparklines and meters. Write the data as HTML children or set it from JS; each chart draws one value axis from zero, a colour-blind-safe palette, a legend, a tooltip on hover and keyboard focus, and dark mode, with an SVG or a canvas engine.

**Highlights**: Web Components, Accessible charts, Colour-blind-safe palette, Keyboard navigation, Dark mode, SVG and canvas

#### [@telperion/lit-kit](libs/lit-kit)
[![npm](https://img.shields.io/npm/v/@telperion/lit-kit.svg)](https://www.npmjs.com/package/@telperion/lit-kit)

Building blocks for Lit elements that keep their state in signals: a `LitElement` that updates when a signal changes and can be extended from a published library, and a controller that follows an Observable or an async iterable while the element is connected.

**Highlights**: Lit, Signals, RxJS, Reactive controllers

#### [@telperion/paintlet](https://www.npmjs.com/package/@telperion/paintlet)
[![npm](https://img.shields.io/npm/v/@telperion/paintlet.svg)](https://www.npmjs.com/package/@telperion/paintlet)

Pre-built CSS Paint API (Houdini) worklets for modern web development. Create stunning visual effects like ripples, rain animations, and organic gradients using the CSS Paint API.

**Highlights**: CSS Houdini, Paint worklets, Visual effects, Animated gradients

#### [@telperion/mfe](libs/mfe)
[![npm](https://img.shields.io/npm/v/@telperion/mfe.svg)](https://www.npmjs.com/package/@telperion/mfe)

Framework-agnostic micro frontends: the contract between a shell and its remotes, and one RxJS stream that loads a remote, mounts it into an element, reports loading, ready and error, and takes it down on unsubscribe, however late it starts. Works with Native Federation, Module Federation or a plain `import()`.

**Highlights**: Micro frontends, Any framework, Any loader, RxJS

#### [@telperion/palette](https://www.npmjs.com/package/@telperion/palette)
[![npm](https://img.shields.io/npm/v/@telperion/palette.svg)](https://www.npmjs.com/package/@telperion/palette)

The colour palette of a design system as CSS custom properties: a Sass mixin writes every base colour's shades mixed in OKLab (static, or `color-mix()` at runtime), a readable text colour on each, a neutral scale and light/dark semantic colours, with the `--tp-color-*` names `@telperion/elements` reads. `ThemePalette` computes the same colours in TypeScript, so tests can check WCAG contrast without a browser.

**Highlights**: Design tokens, OKLab shades, Sass, light-dark(), WCAG contrast checks

#### [@telperion/reactive-storage](https://www.npmjs.com/package/@telperion/reactive-storage)
[![npm](https://img.shields.io/npm/v/@telperion/reactive-storage.svg)](https://www.npmjs.com/package/@telperion/reactive-storage)

RxJS-based reactive wrapper for browser storage APIs (localStorage and sessionStorage). Provides an Observable-based API for real-time storage updates with support for nested property access, automatic synchronization, and FIFO-queued write operations. Serves as the foundation for Angular Signal-based and React hooks-based storage utilities.

**Highlights**: Reactive storage, Observable patterns, Nested property access, Type-safe, FIFO operations, Framework foundation

#### [@telperion/app-kit](libs/app-kit)
[![npm](https://img.shields.io/npm/v/@telperion/app-kit.svg)](https://www.npmjs.com/package/@telperion/app-kit)

Behaviours that apps on any platform share, without a framework and without a look, one import path each:

- [`app-kit/action`](libs/app-kit/src/action): work that can be started from several places, with one rule for overlapping starts (ignore, replace, queue, run in parallel, share the run, or run once more with the newest input) and a state anyone can follow. For the browser and the server.
- [`app-kit/draft`](libs/app-kit/src/draft): what somebody typed and has not saved, field by field: whether a page, a panel or the browser's tab may be left, and stores that bring the text back.
- [`app-kit/notices`](libs/app-kit/src/notices): short messages that go by themselves (toasts), whatever they are: the list, the time and the order, notices from actions, and a list element for keyboard and screen readers.
- [`app-kit/session`](libs/app-kit/src/session): the session of an app, wherever it comes from: whose it is and why it ended, one renewal at a time across tabs, and work that is repeated once after a renewal. With a `fetch` layer.

ng-pack and react-utils have the bindings. `@telperion/action` and `@telperion/session` are the old names of those two.

**Highlights**: Overlap strategies, Cancellation with AbortSignal, Cross-tab renewal and sign-out, RxJS

#### [@telperion/rx-utils](libs/rx-utils)
[![npm](https://img.shields.io/npm/v/@telperion/rx-utils.svg)](https://www.npmjs.com/package/@telperion/rx-utils)
[![npm](https://img.shields.io/npm/dm/@telperion/rx-utils.svg)](https://www.npmjs.com/package/@telperion/rx-utils)

Utility functions and operators for RxJS Observables. Features async iterable conversion, share operators, and Observable extensions.

**Highlights**: RxJS operators, AsyncIterable support, Observable utilities, Debounce buffering, Stream helpers

---

### Framework-Specific Utilities

#### [@telperion/ng-pack](libs/ng-pack)
[![npm](https://img.shields.io/npm/v/@telperion/ng-pack.svg)](https://www.npmjs.com/package/@telperion/ng-pack)
[![npm](https://img.shields.io/npm/dm/@telperion/ng-pack.svg)](https://www.npmjs.com/package/@telperion/ng-pack)

Collection of Angular utilities and libraries organized as secondary entry points. Includes signal-based storage management, template-driven form utilities, and common Angular helpers.

**Sub-modules:**
- **common**: Pipes for extracting keys, values, and entries from Maps, Sets, and plain objects, a `times` pipe for repeating template blocks, an `ObserveSizeDirective` for reactive element size observation, and an `*tngUnless` structural directive (inverse of `*ngIf`)
- **storage-signals**: Signal-based localStorage/sessionStorage/cookies with reactive updates, nested property access, and configurable cookie options
- **sse-client**: HttpClient-inspired SSE client with Observable-based streaming, interceptor chain, and reactive real-time updates
- **fetcher-signal**: Reactive signal-based HTTP fetcher built on `HttpClient` with reactive options, declarative path/query params, built-in `loading`/`error` signals, fallback values, and manual `reload()`
- **template-signal-forms**: Signal-based forms for template-driven forms _(under construction)_
- **utils**: Angular utilities including event modifiers, directive-as-service provider, and Promise-based HTTP client with tuple error handling

**Highlights**: Angular signals, Reactive storage, Cookie storage, SSE client, Interceptors, Real-time streaming, Nested property access, Template forms, Event modifiers, HTTP utilities, Type-safe

#### [@telperion/ng-ui](libs/ng-ui)
[![npm](https://img.shields.io/npm/v/@telperion/ng-ui.svg)](https://www.npmjs.com/package/@telperion/ng-ui)

Angular UI building blocks organized as secondary entry points, friendly to Tailwind v4: form fields that show their label and validation messages, check fields and groups, and a pager for paged lists.

**Highlights**: Template-driven forms, Validation messages, Check groups, Pager, Tailwind v4

#### [@telperion/nest-pack](libs/nest-pack)
[![npm](https://img.shields.io/npm/v/@telperion/nest-pack.svg)](https://www.npmjs.com/package/@telperion/nest-pack)
[![npm](https://img.shields.io/npm/dm/@telperion/nest-pack.svg)](https://www.npmjs.com/package/@telperion/nest-pack)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=nest-pack)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=nest-pack)

NestJS utilities, the server-side counterpart of `ng-pack`, organized as entry points.

**Sub-modules:**
- **access**: `createAccessGuard`, a guard factory for routes about one entity: resolves the caller's access from a route parameter with injected providers, answers 404 for malformed ids or no access and 403 for missing requirements, with typed `require()` and `access()` decorators
- **validation**: `@Trim()`, a class-transformer decorator that trims strings before validation (`class-transformer` is an optional peer dependency)

**Highlights**: NestJS guards, Permission checks, Typed decorators, DTO validation

#### [@telperion/react-utils](libs/react-utils)
[![npm](https://img.shields.io/npm/v/@telperion/react-utils.svg)](https://www.npmjs.com/package/@telperion/react-utils)

React-specific utility hooks and components for modern React development. Simplifies common React patterns and state management. Formerly published as `@thalesrc/react-utils`.

**Highlights**: Custom hooks, React utilities, State management helpers

---

### Messaging & Communication

#### [@telperion/messenger](https://www.npmjs.com/package/@telperion/messenger)
[![npm](https://img.shields.io/npm/v/@telperion/messenger.svg)](https://www.npmjs.com/package/@telperion/messenger)
[![npm](https://img.shields.io/npm/dw/@telperion/messenger.svg)](https://www.npmjs.com/package/@telperion/messenger)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=messenger)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=messenger)

Cross-context messaging library for seamless communication across iframes, Chrome extensions, web workers, broadcast channels, WebRTC data channels, and Electron windows. Built with RxJS for reactive message handling with decorators for clean, declarative APIs.

**Sub-modules:**
- **iframe**: Parent-child window messaging with `IframeMessageClient`, `IframeMessageHost`, and `IframeMessageService`
- **chrome**: Chrome extension communication across background scripts, content scripts, and popups
- **worker**: Main thread ↔ Web Worker communication
- **broadcast**: Tab-to-tab messaging via the Broadcast Channel API
- **rtc**: Peer-to-peer messaging over negotiated RTCDataChannels with automatic channel ID derivation
- **electron**: A window's page ↔ the main process of an Electron app

**Highlights**: Iframe messaging, Chrome extension support, Web Workers, Broadcast API, WebRTC DataChannel, RxJS-based, Decorator API

#### [@telperion/analytics](libs/analytics)
[![npm](https://img.shields.io/npm/v/@telperion/analytics.svg)](https://www.npmjs.com/package/@telperion/analytics)
[![npm](https://img.shields.io/npm/dm/@telperion/analytics.svg)](https://www.npmjs.com/package/@telperion/analytics)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=analytics)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=analytics)

Consent-gated, privacy-first analytics for any framework, the base of `ng-pack/analytics`. A provider loads only after the purposes it needs are granted, page views carry the route pattern instead of the URL, custom events are typed, and the provider's cookies go when consent is taken back. Consent itself stays in the app.

**Sub-modules:**
- **core**: `Analytics`, one RxJS flow over the granted purposes, the pages and the providers
- **ga4**: Google Analytics 4 with Consent Mode v2, no inline snippet
- **privacy**: page views by route pattern, referrer origin only
- **csp**: the Content-Security-Policy sources of the providers that are on
- **testing**: an in-memory page and a recording provider

**Highlights**: Consent Mode v2, GDPR / KVKK, Google Analytics 4, No inline script, CSP, Typed events, RxJS

#### [@telperion/sse](libs/sse)
[![npm](https://img.shields.io/npm/v/@telperion/sse.svg)](https://www.npmjs.com/package/@telperion/sse)
[![npm](https://img.shields.io/npm/dm/@telperion/sse.svg)](https://www.npmjs.com/package/@telperion/sse)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=sse)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=sse)

Framework-agnostic Server-Sent Events over `fetch`, the base of `ng-pack/sse-client`. Unlike `EventSource`, it sends headers (e.g. `Authorization`) and any `fetch` option, reports why a connection failed, and resumes with `Last-Event-ID` on reconnections it controls.

**Sub-modules:**
- **client**: `SseClient`, with interceptors on every connection attempt, configurable reconnection with backoff, and connection state messages; streams are RxJS Observables that `for await` can read too
- **parser**: `EventStreamParser`, a spec-compliant `text/event-stream` parser as an RxJS operator

**Highlights**: Server-Sent Events, fetch streaming, Authorization headers, Last-Event-ID resume, Reconnection, Interceptors, RxJS, Async iterators

---

### Build & Development Tools

#### [@telperion/nx-utils](libs/nx-utils)
[![npm](https://img.shields.io/npm/v/@telperion/nx-utils.svg)](https://www.npmjs.com/package/@telperion/nx-utils)
[![npm](https://img.shields.io/npm/dm/@telperion/nx-utils.svg)](https://www.npmjs.com/package/@telperion/nx-utils)

Nx executors for building and releasing libraries, the ones every `@telperion` package is built and published with. Formerly published as `@thalesrc/nx-utils`; 2.0 keeps only the Rollup builder and the new package.json writer, under the plain names ([migration guide](https://open-source.telperion.tr/nx-utils/guides/migrating-to-2)).

**Executors:**
- **ts-builder**: a Rollup library builder: per-file and flat ESM, CommonJS, IIFE and UMD bundles, `.d.ts` and `.d.cts` types, tree-shaken, with a build manifest
- **fill-package-json**: the published `package.json`: an exports map in spec order from the build manifest, `sideEffects`, top-level and CDN fields
- **verify-exports**, **verify-file-names**: release checks for subpath imports that consumers cannot resolve and file names that differ only in case
- **gzip-budget**: fails when the gzipped initial bundle of a web app is over budget
- **copy**, **run-parallel**, **watch**, **run-for-each**, **platform-runner**: copying with replacements and image resizing, and runners for ordered parallel, watched, per-item and per-platform commands

**Highlights**: Rollup, ESM + CJS, Exports map, Release checks, Gzip budgets, Parallel commands

#### [@telperion/node-utils](libs/node-utils)
[![npm](https://img.shields.io/npm/v/@telperion/node-utils.svg)](https://www.npmjs.com/package/@telperion/node-utils)
[![npm](https://img.shields.io/npm/dm/@telperion/node-utils.svg)](https://www.npmjs.com/package/@telperion/node-utils)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=node-utils)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=node-utils)

Node.js-specific utility functions for server-side development, file system operations, and CLI tools. Formerly published as `@thalesrc/node-utils`.

**Sub-modules:**
- **crypto**: `AesGcmCipher`, AES-256-GCM string encryption with key rotation and associated data; `sha256`, `randomToken`, `pkceChallenge` and `safeEqual` for opaque tokens, PKCE and constant-time secret checks
- **net**: `publicOnlyConnector`, an undici connector that connects only to public addresses, against SSRF and DNS rebinding when a server fetches URLs its users enter; `resolvePublic`, `isPublicAddress` and `HostAllowlist` (`undici` is an optional peer dependency)
- **pg**: `PgNotifications`, Postgres `LISTEN` as RxJS observables over one shared connection, with `liveQuery` for state read again on each notification; `PgAdvisoryLocks`, transactions holding advisory locks on string keys; `PgPredicates`, `@telperion/js-utils/predicate` predicates compiled to `jsonb` conditions; `PgSql`, composable SQL fragments with parameters (`pg` and `rxjs` are optional peer dependencies)
- **testing/http**: `HttpSession`, `fetch` with a per-host cookie jar and manual redirects, and `EventStream`, a `text/event-stream` reader with headers and framework-free waiting, for end-to-end tests
- **testing/mail**: `MemoryMailTransport`, a nodemailer transport that keeps mails in memory for tests
- **testing/typeorm**: `MemoryRepository` and `MemoryDataSource`, an in-memory TypeORM repository and data source with transaction rollback for unit tests (`typeorm` is an optional peer dependency)

**Highlights**: File system utilities, CLI helpers, Encryption at rest, TypeORM test doubles

---

### Infrastructure & DevOps

#### [auto-proxy](apps/auto-proxy)
[![GitHub Container Registry](https://img.shields.io/badge/ghcr.io-auto--proxy-blue)](https://github.com/telperiontech/telperion/pkgs/container/auto-proxy)

Docker-aware nginx reverse proxy with automatic SSL and service discovery. Perfect for development environments with support for HTTP/HTTPS, gRPC, databases (PostgreSQL, MySQL, Redis, MongoDB), automatic SSL certificates, and Docker container discovery.

**Highlights**: Automatic SSL, gRPC support, Database proxying, Docker integration, Development-optimized

#### [beacon](apps/beacon)
[![GitHub Container Registry](https://img.shields.io/badge/ghcr.io-beacon-blue)](https://github.com/telperiontech/telperion/pkgs/container/beacon)

Self-hosted panel for the release lifecycle of packages across repos: where each version stands (tagged, built, published, deployed), which ones are stuck between two stages, and buttons to release, deploy and re-run. Plans chain releases, dependency updates and deploys.

**Highlights**: Live release chains, Release plans, Automation API and MCP server, npm and OCI registries, SQLite

#### [dev-containers](apps/dev-containers)
[![GitHub Container Registry](https://img.shields.io/badge/ghcr.io-dev--containers-blue)](https://github.com/telperiontech/telperion/pkgs/container/dev-containers)

Runs the dev servers of a pnpm workspace in isolated containers, so a hole in a dev server or an infected package does not reach your machine. One image holds the toolchain, a firewall per app, a one-way source mirror and the CLI; a project commits a small bootstrap file and a JSON config.

**Highlights**: No host mount in app containers, Egress firewall, Live reload and debugging, Worktrees side by side, Checked export of builds

#### [docker-frp](apps/docker-frp)
[![GitHub Container Registry](https://img.shields.io/badge/ghcr.io-docker--frp-blue)](https://github.com/telperiontech/telperion/pkgs/container/docker-frp)

Comprehensive Docker container for Fast Reverse Proxy (FRP) with both server and client modes. Features web-based admin UI, multiple proxy types (TCP, UDP, HTTP, HTTPS), and easy configuration.

**Highlights**: FRP server/client, Web admin UI, Multi-protocol, Easy setup, Multi-platform support

#### [frp-gate](apps/frp-gate)
[![GitHub Container Registry](https://img.shields.io/badge/ghcr.io-frp--gate-blue)](https://github.com/telperiontech/telperion/pkgs/container/frp-gate)

Multi-tenant gateway for frp. One frps is shared by many clients, and each client may only claim the host names and ports it was granted. It works as an frps server plugin, answers Caddy's on-demand TLS `ask`, and has a small admin UI and JSON API.

**Highlights**: Per-client tokens, Host patterns like `*.{client}.<zone>`, Fast revocation, Caddy on-demand TLS, SQLite, amd64/arm64

#### [switchyard](apps/switchyard)
[![GitHub Container Registry](https://img.shields.io/badge/ghcr.io-switchyard-blue)](https://github.com/telperiontech/telperion/pkgs/container/switchyard)

Self-hosted panel for people who run GitHub Actions jobs on a few machines of their own: which machine is up, how full it is and what it runs on, live. A small agent on each machine reports its job slots, its power state and what it offers (`linux`, `android`, `xcode`), and `runner-route` can route by the result.

**Highlights**: Works with autoscaled runners, Agent for macOS, Linux and Windows, Status endpoint for runner-route, Prometheus metrics, SQLite, amd64/arm64

#### [runner-route](actions/runner-route)

Composite GitHub Action that picks where a later job runs by what the job needs (`linux`, `android`, `xcode`): a self-hosted group of runners that offers it and has room, else a GitHub-hosted runner while the quota lasts, else a queue on a matching machine. Use it as `telperiontech/telperion/actions/runner-route@runner-route-v<version>`.

**Highlights**: Ordered profiles, Runner availability from the GitHub API, Optional status endpoint with a jq rule, Fallback to hosted runners, Bash + curl + jq

---

## 🚀 Quick Start

### Installation

Install individual packages as needed:

```bash
# JavaScript utilities
npm install @telperion/js-utils

# TypeScript types
npm install @telperion/extra-ts-types

# RxJS utilities
npm install @telperion/rx-utils

# What apps share: actions, drafts, notices and the session
npm install @telperion/app-kit

# Nx utilities (dev dependency)
npm install -D @telperion/nx-utils

# Building blocks for Lit elements
npm install @telperion/lit-kit

# Messenger (cross-context messaging)
npm install @telperion/messenger

# Micro frontends
npm install @telperion/mfe

# Paint API worklets
npm install @telperion/paintlet

# Colour palette (Sass + TypeScript)
npm install @telperion/palette
```

### Usage Examples

**JavaScript Utilities:**
```typescript
import { compact, uniquify, debounce } from '@telperion/js-utils';

const arr = [1, 2, 2, 3, null, undefined, 4];
compact(arr);    // [1, 2, 2, 3, 4]
uniquify(arr);   // [1, 2, 3, null, undefined, 4]

debounce(() => console.log('Debounced!'), 300);
```

**Drag & Drop (via @telperion/elements):**
```html
<script type="module">
import '@telperion/elements/drag-drop';
</script>

<tp-drag name="item" replaceclone>
  <div>Drag me!</div>
</tp-drag>

<tp-dropzone accept="item">
  <div>Drop here!</div>
</tp-dropzone>
```

**RxJS Utilities:**
```typescript
import { interval } from 'rxjs';
import { toAsyncIteratable } from '@telperion/rx-utils';

const observable = interval(1000);
for await (const value of toAsyncIteratable(observable)) {
  console.log(value);
}
```

**Messenger:**
```typescript
import { IframeMessageClient, Request } from '@telperion/messenger/iframe';
import { Observable } from 'rxjs';

class MyClient extends IframeMessageClient {
  @Request('getData')
  fetchData(query: string): Observable<any> {
    return null!; // Implementation handled by decorator
  }
}

const client = new MyClient();
client.fetchData('user').subscribe(data => console.log(data));
```

---

## 🏗️ Monorepo Structure

This project is built with [Nx](https://nx.dev), a powerful build system for monorepos.

```
telperion/
├── libs/
│   ├── js-utils/              # JavaScript utilities
│   ├── ts-utils/              # TypeScript utilities
│   ├── extra-ts-types/        # TypeScript types
│   ├── app-kit/               # Behaviours apps share: actions, the session
│   ├── action/                # Old name of app-kit/action
│   ├── analytics/             # Consent-gated analytics
│   ├── dom-utils/             # DOM utilities
│   ├── elements/              # Web components
│   ├── charts/                # Accessible chart elements
│   ├── lit-kit/               # Building blocks for Lit elements
│   ├── paintlet/              # CSS Paint API worklets
│   ├── mfe/                   # Micro frontend contract and mounting
│   ├── palette/               # Colour palette (Sass mixin + TS)
│   ├── ng-pack/               # Angular utilities
│   ├── ng-ui/                 # Angular UI building blocks
│   ├── nest-pack/             # NestJS utilities
│   ├── react-utils/           # React utilities
│   ├── rx-utils/              # RxJS utilities
│   ├── reactive-storage/      # Reactive storage
│   ├── session/               # Old name of app-kit/session
│   ├── messenger/             # Messaging library
│   ├── sse/                   # Server-Sent Events client
│   ├── node-utils/            # Node.js utilities
│   ├── nx-utils/              # Nx executors
│   └── go-kit/                # Shared Go packages
├── apps/
│   ├── auto-proxy/            # Auto proxy Docker image
│   ├── beacon/                # Release lifecycle panel (Go)
│   ├── dev-containers/        # Isolated containers for dev servers (Docker image)
│   ├── docker-frp/            # FRP Docker image
│   ├── frp-gate/              # Multi-tenant frp gateway (Go)
│   ├── switchyard/            # Panel for self-hosted runners, and its agent (Go)
│   └── osw/                   # osw web apps (shell, home)
├── actions/
│   └── runner-route/          # GitHub Action: pick a self-hosted runner or a fallback
├── nx.json
├── package.json
└── tsconfig.base.json
```

### Development Commands

```bash
# Run tests for a specific library
nx test js-utils

# Build a library
nx build elements

# Run all tests
nx run-many -t test

# Visualize the project graph
nx graph
```

---

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

---

## 📖 Documentation

- [Website](https://telperion.tr)
- [Documentation](https://open-source.telperion.tr)
- Examples to try in StackBlitz: [messenger](https://stackblitz.com/github/telperiontech/telperion/tree/main/libs/messenger/example?file=src/main.ts), [elements](https://stackblitz.com/github/telperiontech/telperion/tree/main/libs/elements/example?file=index.html), [ng-pack](https://stackblitz.com/github/telperiontech/telperion/tree/main/libs/ng-pack/example?file=src/app/app.ts)

---

## 📄 License

Each package carries its own `LICENSE` file, which takes precedence. Packages without one fall under the root [LICENSE](LICENSE) (MIT).

| License | Packages |
| --- | --- |
| [MIT](LICENSE) | All libraries in `libs/` except `go-kit`, plus `apps/auto-proxy`, `apps/osw` and `actions/` |
| [Apache-2.0](apps/frp-gate/LICENSE) | `apps/beacon`, `apps/dev-containers`, `apps/docker-frp`, `apps/frp-gate`, `apps/switchyard`, `libs/go-kit` |

---

## 👨‍💻 Author

**Ali Şahin Özçelik**

- Website: [alisah.in](https://alisah.in)
- Email: alisahinozcelik@gmail.com
- GitHub: [@alisahinozcelik](https://github.com/alisahinozcelik)

---

## 💖 Sponsors

All Telperion libraries are and stay free and open source (MIT / Apache-2.0). Sponsorship pays for the time to maintain them.
Tiers: **Supporter** $5, **Backer** $15, **Maintainer's Circle** $50 (priority triage on one issue a month), **Company Sponsor** $200 (logo here and an invoice), **Partner** $500 (max 3, 2 hours a month of direct help).

- 💖 [Sponsor on GitHub](https://github.com/sponsors/telperiontech) (main channel)
- 💰 [Support on Patreon](https://www.patreon.com/alisahin)
- 🏢 Companies that need an invoice, or consulting on these libraries: [telperion.tr](https://telperion.tr/en/contact/)

<p align="center">
  <a href="https://github.com/sponsors/telperiontech">
    <img src="https://raw.githubusercontent.com/telperiontech/telperion/main/.github/sponsorkit/sponsors.svg" alt="Telperion sponsors" />
  </a>
</p>

Other ways to help: ⭐ star the repository, report bugs or suggest features via [issues](https://github.com/telperiontech/telperion/issues), and share the libraries with your network.

---

## 🔗 Links

- [GitHub Repository](https://github.com/telperiontech/telperion)
- [npm Organization](https://www.npmjs.com/org/telperion)
- [GitHub Packages](https://github.com/orgs/telperiontech/packages)
- [Issues](https://github.com/telperiontech/telperion/issues)
- [Discussions](https://github.com/telperiontech/telperion/discussions)

---

<div align="center">

**Made with ❤️ by [Telperion](https://github.com/telperiontech)**

</div>
