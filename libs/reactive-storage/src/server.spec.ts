/**
 * @jest-environment node
 */
import { firstValueFrom } from 'rxjs';

import { MemoryCookieJar } from './memory-cookie-jar';
import { MemoryStorage } from './memory-storage';
import { ReactiveCookieStorage } from './reactive-cookie-storage';
import { ReactiveWebLocalStorage } from './reactive-web-local-storage';
import { ReactiveWebSessionStorage } from './reactive-web-session-storage';

/**
 * Server-side rendering runs in Node, where there is no `window`, `localStorage`, `sessionStorage`
 * or `document`: the storages are created there too, and keep their stores in memory.
 */
describe('without a browser (server-side rendering)', () => {
  it('runs in Node', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
  });

  it.each([
    ['ReactiveWebLocalStorage', () => new ReactiveWebLocalStorage('app')],
    ['ReactiveWebSessionStorage', () => new ReactiveWebSessionStorage('app')],
  ])('%s keeps its stores in memory', async (_, create) => {
    const storage = create();

    expect(storage.storage).toBeInstanceOf(MemoryStorage);
    await expect(firstValueFrom(storage.get('settings', 'theme'))).resolves.toBeUndefined();

    await storage.set('settings', 'theme', 'dark');

    await expect(firstValueFrom(storage.get('settings', 'theme'))).resolves.toBe('dark');
    expect(storage.storage.getItem('app/settings')).toBe('{"theme":"dark"}');
  });

  it('gives every instance its own memory', async () => {
    const first = new ReactiveWebLocalStorage('app');
    const second = new ReactiveWebLocalStorage('app');

    await first.set('session', 'token', 'abc');

    await expect(firstValueFrom(second.get('session', 'token'))).resolves.toBeUndefined();
  });

  it('ReactiveCookieStorage keeps its cookies in memory', async () => {
    const storage = new ReactiveCookieStorage('app', { path: '/', maxAge: 60 });

    await storage.set('consent', 'analytics', true);
    await expect(firstValueFrom(storage.get('consent', 'analytics'))).resolves.toBe(true);

    await storage.delete('consent');
    await expect(firstValueFrom(storage.get('consent', 'analytics'))).resolves.toBeUndefined();
  });
});

describe('MemoryStorage', () => {
  it('implements the Web Storage interface', () => {
    const storage = new MemoryStorage();

    storage.setItem('a', '1');
    storage.setItem('b', 2 as unknown as string);

    expect(storage.length).toBe(2);
    expect(storage.key(0)).toBe('a');
    expect(storage.key(2)).toBeNull();
    expect(storage.getItem('b')).toBe('2');
    expect(storage.getItem('c')).toBeNull();

    storage.removeItem('a');
    expect(storage.length).toBe(1);

    storage.clear();
    expect(storage.length).toBe(0);
  });
});

describe('MemoryCookieJar', () => {
  it('reads like document.cookie and drops expired cookies', () => {
    const jar = new MemoryCookieJar();

    jar.cookie = 'a=1; path=/; max-age=60';
    jar.cookie = 'b=%7B%7D; secure';
    expect(jar.cookie).toBe('a=1; b=%7B%7D');

    jar.cookie = 'a=2';
    expect(jar.cookie).toBe('a=2; b=%7B%7D');

    jar.cookie = 'a=; max-age=0';
    jar.cookie = `b=; expires=${new Date(0).toUTCString()}`;
    expect(jar.cookie).toBe('');
  });
});
