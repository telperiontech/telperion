import type { BrowserWindow, WebContentsView } from 'electron';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { firstValueFrom, NEVER, Observable, of, throwError, toArray } from 'rxjs';
import { finalize } from 'rxjs/operators';

import { type FakeFrame, FakeWindow, page } from '../../config/fake-electron';
import {
  ElectronMessageClient, ElectronMessageHost, ElectronMessageService, type ElectronOptions, type ElectronWindow, Listen, Publish, Request, Subscribe,
} from './index';
import { exposeMessenger } from './preload';

vi.mock('electron', () => import('../../config/fake-electron'));

const ORIGIN = 'app://my-app';
const APP: FakeFrame = { origin: ORIGIN, parent: null };

/** What either side asks of the other */
class Client extends ElectronMessageClient {
  @Request('read', { single: true })
  read(_length: number): Promise<Uint8Array> {
    return null!;
  }

  @Request('count')
  count(_to: number): Observable<number> {
    return null!;
  }

  @Request('fail', { single: true })
  fail(_how: 'throw' | 'reject' | 'error'): Promise<void> {
    return null!;
  }

  @Request('uncopyable')
  uncopyable(): Observable<unknown> {
    return null!;
  }

  @Request('echo', { single: true })
  echo(_value: unknown): Promise<unknown> {
    return null!;
  }

  @Request('endless', { single: true })
  endless(): Promise<never> {
    return null!;
  }

  @Request('nobody', { single: true })
  nobody(): Promise<void> {
    return null!;
  }

  @Publish('news')
  tell(_value: number): void {}

  @Subscribe('news')
  news(): Observable<number> {
    return null!;
  }
}

class Host extends ElectronMessageHost {
  readonly started = vi.fn();
  readonly stopped = vi.fn();

  @Listen('read')
  async read(length: number): Promise<Uint8Array> {
    return new Uint8Array(length).fill(7);
  }

  @Listen('count')
  count(to: number): Observable<number> {
    return of(...Array.from({ length: to }, (_, index) => index + 1));
  }

  @Listen('fail')
  fail(how: string): unknown {
    if (how === 'throw') throw new Error(how);

    return how === 'reject' ? Promise.reject(new Error(how)) : throwError(() => new Error(how));
  }

  @Listen('uncopyable')
  uncopyable(): Observable<unknown> {
    return new Observable(subscriber => {
      subscriber.next(() => undefined);

      return this.stopped;
    });
  }

  @Listen('echo')
  echo(value: unknown): unknown {
    return value;
  }

  @Listen('endless')
  endless(): Observable<never> {
    this.started();

    return NEVER.pipe(finalize(this.stopped));
  }

  @Publish('news')
  tell(_value: number): void {}

  @Subscribe('news')
  news(): Observable<number> {
    return null!;
  }
}

describe('Electron transport', () => {
  let window: FakeWindow;
  let main: ElectronOptions;
  /** A new one per test: a page's connection lives as long as the page, which is this whole file here */
  let name: string;
  let tests = 0;

  /** Runs the preload script of a page the window shows */
  function load(frame: FakeFrame = APP, into = window): ElectronOptions {
    Object.assign(page, { window: into, frame });
    exposeMessenger(name);

    return { name };
  }

  beforeEach(() => {
    window = new FakeWindow();
    name = `spec-${++tests}`;
    main = { window, origin: ORIGIN, name };
  });

  afterEach(() => {
    page.ports.splice(0).forEach(port => port.close());
  });

  it('should take the windows of Electron', () => {
    expectTypeOf<BrowserWindow>().toMatchTypeOf<ElectronWindow>();
    expectTypeOf<WebContentsView>().toMatchTypeOf<ElectronWindow>();
  });

  describe.each([
    ['a page to the main process', () => ({ host: new Host(main), client: new Client(load()) })],
    ['the main process to a page', () => ({ client: new Client(main), host: new Host(load()) })],
  ])('from %s', (_, open) => {
    it('should answer with a value, bytes included', async () => {
      expect(await open().client.read(3)).toEqual(new Uint8Array([7, 7, 7]));
    });

    it('should answer with a stream of values', async () => {
      expect(await firstValueFrom(open().client.count(3).pipe(toArray()))).toEqual([1, 2, 3]);
    });

    it.each(['throw', 'reject', 'error'] as const)('should pass on the error of a handler that fails with %s', async how => {
      await expect(open().client.fail(how)).rejects.toThrow(how);
    });

    it('should refuse a path nothing listens on', async () => {
      await expect(open().client.nobody()).rejects.toThrow('Nothing listens on "nobody"');
    });

    it('should fail a request whose body cannot be copied', async () => {
      await expect(open().client.echo(() => undefined)).rejects.toThrow('could not be cloned');
    });

    it('should fail a request whose answer cannot be copied, and stop its handler', async () => {
      const { client, host } = open();

      await expect(firstValueFrom(client.uncopyable())).rejects.toThrow('could not be cloned');
      expect(host.stopped).toHaveBeenCalledOnce();
    });

    it('should pass events both ways', async () => {
      const { client, host } = open();
      const heard = [firstValueFrom(client.news()), firstValueFrom(host.news())];

      await client.read(1);
      client.tell(1);
      host.tell(2);

      expect(await Promise.all(heard)).toEqual([2, 1]);
    });

    it('should stop answering once terminated', async () => {
      const { client, host } = open();
      const answer = vi.fn();

      client.endless().then(answer, answer);
      await vi.waitFor(() => expect(host.started).toHaveBeenCalledOnce());
      host.terminate();

      expect(host.stopped).toHaveBeenCalledOnce();
      await expect(client.read(1)).rejects.toThrow('Nothing listens on "read"');
      expect(answer).not.toHaveBeenCalled();
    });
  });

  it('should send and answer requests with one service on each side', async () => {
    class MainService extends ElectronMessageService {
      @Request('theme', { single: true })
      theme(): Promise<string> {
        return null!;
      }

      @Listen('double')
      double(value: number): number {
        return value * 2;
      }
    }

    class PageService extends ElectronMessageService {
      @Request('double', { single: true })
      double(_value: number): Promise<number> {
        return null!;
      }

      @Listen('theme')
      theme(): string {
        return 'dark';
      }
    }

    const inMain = new MainService(main);
    const inPage = new PageService(load());

    expect(await Promise.all([inMain.theme(), inPage.double(2)])).toEqual(['dark', 4]);
  });

  it('should share the channel between the hosts and clients of a side', async () => {
    class Other extends ElectronMessageHost {
      @Listen('nobody')
      nobody(): void {}
    }

    new Host(main);
    new Other(main);

    const options = load();
    const [first, second] = [new Client(options), new Client(options)];

    expect(await Promise.all([first.echo('a'), second.echo('b'), first.nobody()])).toEqual(['a', 'b', undefined]);
  });

  it('should use a common name when none is given', async () => {
    Object.assign(page, { window, frame: APP });
    new Host({ window, origin: ORIGIN });
    exposeMessenger();

    expect(await new Client().read(1)).toEqual(new Uint8Array([7]));
    expect(Client.isExposed()).toBe(true);
    expect(Client.isExposed('other')).toBe(false);
  });

  it('should keep the windows apart', async () => {
    const other = new FakeWindow();
    const hosts = [new Host(main), new Host({ window: other, origin: ORIGIN, name })];

    void new Client(load()).endless().catch(() => undefined);
    await vi.waitFor(() => expect(hosts[0].started).toHaveBeenCalledOnce());

    expect(hosts[1].started).not.toHaveBeenCalled();
  });

  it('should refuse a second origin for the channel of a window', () => {
    new Host(main);

    expect(() => new Client({ window, origin: 'https://example.com', name })).toThrow(`already open for ${ORIGIN}, not for https://example.com`);
  });

  describe('with a page of another origin', () => {
    it.each<[string, FakeFrame]>([
      ['another origin', { origin: 'https://example.com', parent: null }],
      ['an origin that starts like the right one', { origin: 'app://my-app.example', parent: null }],
      ['a frame inside a page', { origin: ORIGIN, parent: {} }],
      ['a page that has gone', null],
    ])('should answer %s with an error and not run the handler', async (_, frame) => {
      const host = new Host(main);

      await expect(new Client(load(frame)).endless()).rejects.toThrow('The main process does not accept this page');
      expect(host.started).not.toHaveBeenCalled();
    });

    it('should neither take its events nor send it anything', async () => {
      const heard = vi.fn();
      const asked = vi.fn();
      const host = new Host(main);
      const client = new Client(main);
      const refused = new Client(load({ origin: 'https://example.com', parent: null }));

      host.news().subscribe(heard);
      refused.news().subscribe(heard);
      refused.tell(1);
      host.tell(2);
      client.echo('secret').then(asked, asked);
      await refused.read(1).catch(() => undefined);

      expect(heard).not.toHaveBeenCalled();
      expect(asked).not.toHaveBeenCalled();
    });
  });

  it('should ignore what is neither a request, a response nor an event', async () => {
    new Host(main);
    new Client(main);

    const client = new Client(load());
    const bridge = (globalThis as unknown as Record<string, { post(message: unknown): void }>)[`messenger-electron:${name}`];

    [null, 'text', {}, { path: 1, id: 'a' }, { path: 'read' }, { completed: true }].forEach(message => bridge.post(message));
    window.webContents.ipc.emit(`messenger-electron:${name}`, { senderFrame: APP, ports: [] });

    expect(await client.read(1)).toEqual(new Uint8Array([7]));
  });

  describe('when the page comes and goes', () => {
    /** The page's end of the port of the last page */
    const leave = () => page.ports.at(-1)!.close();

    it('should keep a request until the page is there, and drop an event', async () => {
      const client = new Client(main);
      const heard = vi.fn();
      const answers = Promise.all([client.echo('first'), client.echo('second')]);

      client.tell(1);

      const host = new Host(load());

      host.news().subscribe(heard);

      expect(await answers).toEqual(['first', 'second']);
      expect(heard).not.toHaveBeenCalled();
    });

    it('should fail what the page did not answer, and send the next request to the next page', async () => {
      const client = new Client(main);
      const host = new Host(load());
      const unanswered = client.endless();

      unanswered.catch(() => undefined);
      await vi.waitFor(() => expect(host.started).toHaveBeenCalledOnce());
      leave();
      await expect(unanswered).rejects.toThrow('The page went away before it answered');

      const next = client.echo('again');

      name = `${name}-next`;

      // The same channel in the main process, another page: this file has one global, so it gets a name of its own
      const channel = `messenger-electron:${main.name}`;
      window.webContents.ipc.once(`messenger-electron:${name}`, (event: unknown) => window.webContents.ipc.emit(channel, event));
      new Host(load());

      expect(await next).toBe('again');
    });

    it('should stop the handlers that were answering it', async () => {
      const host = new Host(main);

      void new Client(load()).endless().catch(() => undefined);
      await vi.waitFor(() => expect(host.started).toHaveBeenCalledOnce());
      leave();

      await vi.waitFor(() => expect(host.stopped).toHaveBeenCalledOnce());
    });

    it('should let the next page replace one whose port has yet to close', async () => {
      const host = new Host(main);

      void new Client(load()).endless().catch(() => undefined);
      await vi.waitFor(() => expect(host.started).toHaveBeenCalledOnce());
      load();

      expect(host.stopped).toHaveBeenCalledOnce();
    });

    it('should fail every request once the window is closed', async () => {
      const client = new Client(main);
      const waiting = client.read(1);

      window.close();

      await expect(waiting).rejects.toThrow('The window is closed');
      await expect(client.read(1)).rejects.toThrow('The window is closed');
    });
  });
});
