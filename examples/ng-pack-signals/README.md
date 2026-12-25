# ng-pack: storage and event streams as Angular signals

[Open in StackBlitz](https://stackblitz.com/github/telperiontech/telperion/tree/main/examples/ng-pack-signals?file=src/app/app.ts)

- [`src/app/settings.ts`](./src/app/settings.ts): `localStorageSignal()` reads and writes `localStorage` as a signal. Every component and tab that reads the same item follows it.
- [`src/app/live-edits.ts`](./src/app/live-edits.ts): `sseStateSignal()` turns a stream of server-sent events into a signal, with its connection state. The events come from [Wikimedia's public stream](https://wikitech.wikimedia.org/wiki/Event_Platform/EventStreams_HTTP_Service).

See the [ng-pack docs](https://open-source.telperion.tr/ng-pack) for the rest of the package.

`lru-cache` is listed in `package.json` only to keep the Angular CLI on version 11.5: 11.6.6 fails in StackBlitz with "Cannot write private member #e".
