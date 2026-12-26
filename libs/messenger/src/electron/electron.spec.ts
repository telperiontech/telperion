import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstValueFrom, NEVER, Observable, of, throwError, toArray } from 'rxjs';
import { finalize } from 'rxjs/operators';

import { ElectronMessageClient, Publish, Request, Subscribe } from './index';
import { ElectronMessageHost, type ElectronMessageHostOptions, Listen } from './main';
import { exposeMessenger } from './preload';
import { ipcMain, page } from '../../config/fake-electron';

vi.mock('electron', () => import('../../config/fake-electron'));

const APP = { origin: 'app://my-app' };
const accepts: ElectronMessageHostOptions['accepts'] = frame => frame.origin === APP.origin;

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

  @Request('endless')
  endless(): Observable<never> {
    return null!;
  }

  @Request('nobody', { single: true })
  nobody(): Promise<void> {
    return null!;
  }

  @Publish('up')
  up(_value: number): void {}

  @Subscribe('down')
  down(): Observable<number> {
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

  @Subscribe('up')
  up(): Observable<number> {
    return null!;
  }

  @Publish('down')
  down(_value: number): void {}
}

/** A page: its preload script and a client in it */
function open(frame: typeof page.frame = APP, name = 'files'): Client {
  page.frame = frame;
  exposeMessenger(name);

  return new Client(name);
}

describe('Electron transport', () => {
  let host: Host;

  beforeEach(() => {
    host = new Host('files', { accepts });
  });

  afterEach(() => {
    host.terminate();
    page.ports.splice(0).forEach(port => port.close());
  });

  it('should answer with a value, bytes included', async () => {
    expect(await open().read(3)).toEqual(new Uint8Array([7, 7, 7]));
  });

  it('should answer with a stream of values', async () => {
    expect(await firstValueFrom(open().count(3).pipe(toArray()))).toEqual([1, 2, 3]);
  });

  it('should answer each of two pages, and two clients of one page, with their own', async () => {
    const first = open();
    const second = new Client('files');
    const other = open();

    expect(await Promise.all([first.echo('a'), second.echo('b'), other.echo('c')])).toEqual(['a', 'b', 'c']);
  });

  it.each(['throw', 'reject', 'error'] as const)('should pass on the error of a handler that fails with %s', async how => {
    await expect(open().fail(how)).rejects.toThrow(how);
  });

  it('should refuse a path nothing listens on', async () => {
    await expect(open().nobody()).rejects.toThrow('Nothing listens on "nobody"');
  });

  it('should fail a request whose body cannot be copied', async () => {
    await expect(open().echo(() => undefined)).rejects.toThrow('could not be cloned');
  });

  it('should fail a request whose answer cannot be copied, and stop its handler', async () => {
    await expect(firstValueFrom(open().uncopyable())).rejects.toThrow('could not be cloned');
    expect(host.stopped).toHaveBeenCalledOnce();
  });

  describe('with a page it does not accept', () => {
    it.each([
      ['another origin', { origin: 'https://example.com' }],
      ['an origin that starts like the accepted one', { origin: 'app://my-app.example' }],
      ['a page that has gone', null],
    ])('should answer %s with an error and not run the handler', async (_, frame) => {
      const client = open(frame);
      const error = await firstValueFrom(client.endless()).catch((reason: Error) => reason);

      expect(error).toEqual(new Error('The host does not accept this page'));
      expect(host.started).not.toHaveBeenCalled();
    });

    it('should refuse the page when `accepts` throws, and go on with the others', async () => {
      host.terminate();
      host = new Host('files', { accepts: frame => (frame.origin === APP.origin ? true : JSON.parse('')) });

      await expect(open({ origin: 'https://example.com' }).read(1)).rejects.toThrow('does not accept');
      expect(await open().read(1)).toEqual(new Uint8Array([7]));
    });

    it('should neither take nor send events', async () => {
      const received = vi.fn();
      const refused = open({ origin: 'https://example.com' });

      host.up().subscribe(received);
      refused.down().subscribe(received);
      refused.up(1);
      host.down(2);
      await refused.read(1).catch(() => undefined);

      expect(received).not.toHaveBeenCalled();
    });
  });

  it('should ignore what is neither a request nor an event', async () => {
    const client = open();
    const bridge = (globalThis as unknown as Record<string, { post(message: unknown): void }>)['messenger-electron:files'];

    [null, 'text', {}, { path: 1, id: 'a' }, { path: 'read' }].forEach(message => bridge.post(message));

    expect(await client.read(1)).toEqual(new Uint8Array([7]));
  });

  it('should ignore a connection without a port', () => {
    expect(() => ipcMain.emit('messenger-electron:files', { senderFrame: APP, ports: [] })).not.toThrow();
  });

  it('should pass events both ways, to every page', async () => {
    const pages = [open(), open()];
    const received = pages.map(client => firstValueFrom(client.down()));
    const up = firstValueFrom(host.up());

    pages[0].up(5);
    expect(await up).toBe(5);

    host.down(6);
    expect(await Promise.all(received)).toEqual([6, 6]);
  });

  it('should stop the handlers of a page that goes away, and only those', async () => {
    const leaving = open();
    const [port] = page.ports;

    leaving.endless();
    open().endless();
    await vi.waitFor(() => expect(host.started).toHaveBeenCalledTimes(2));

    port.close();
    await vi.waitFor(() => expect(host.stopped).toHaveBeenCalledOnce());
  });

  it('should take one host per name, until it is terminated', async () => {
    open().endless();
    await vi.waitFor(() => expect(host.started).toHaveBeenCalledOnce());

    expect(() => new Host('files', { accepts })).toThrow('already an ElectronMessageHost named "files"');

    host.terminate();
    expect(host.stopped).toHaveBeenCalledOnce();

    host = new Host('files', { accepts });
    expect(await open().read(1)).toEqual(new Uint8Array([7]));
  });

  it('should tell whether the preload script exposed a name', () => {
    open();

    expect(Client.isExposed('files')).toBe(true);
    expect(Client.isExposed('other')).toBe(false);
  });
});
