# messenger: a web worker called like a class

[Open in StackBlitz](https://stackblitz.com/github/telperiontech/telperion/tree/main/examples/messenger-worker?file=src/main.ts)

- [`src/main.ts`](./src/main.ts) is the client: `primes.count(limit)` returns an `Observable` of the worker's progress, `primes.isPrime(value)` a `Promise`.
- [`src/primes.worker.ts`](./src/primes.worker.ts) is the host: each `@Listen` method answers one request.

The same decorators work over iframes, broadcast channels, WebRTC and Chrome extension ports. See the [messenger docs](https://open-source.telperion.tr/messenger).
