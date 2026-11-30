import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { filter, firstValueFrom, map, ReplaySubject, scan } from 'rxjs';

/**
 * One request the server received, and its open response
 */
export interface Exchange {
  request: IncomingMessage;
  response: ServerResponse;
}

/**
 * A local HTTP server for tests: every request goes to `handle`, which opens an event stream by default
 */
export class EventServer {
  /**
   * Answers a request; the default opens an event stream and keeps it open
   */
  handle: (exchange: Exchange, index: number) => void = EventServer.stream;

  readonly #exchanges = new ReplaySubject<Exchange>();
  readonly #server: Server = createServer((request, response) => this.#exchanges.next({ request, response }));
  readonly #all = this.#exchanges.pipe(scan((all: Exchange[], exchange) => [...all, exchange], []));

  constructor() {
    this.#all.subscribe(all => this.handle(all[all.length - 1], all.length - 1));
  }

  get url(): string {
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
  }

  listen(): Promise<void> {
    return new Promise(resolve => this.#server.listen(0, '127.0.0.1', resolve));
  }

  /**
   * The `index`th request (from 0), once it has arrived
   */
  exchange(index: number): Promise<Exchange> {
    return firstValueFrom(
      this.#all.pipe(
        filter(all => all.length > index),
        map(all => all[index]),
      ),
    );
  }

  close(): Promise<void> {
    this.#server.closeAllConnections();

    return new Promise(resolve => this.#server.close(() => resolve()));
  }

  static stream({ response }: Exchange): void {
    response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
    response.flushHeaders();
  }
}
