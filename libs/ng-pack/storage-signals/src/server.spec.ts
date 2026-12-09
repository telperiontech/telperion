import { type FactoryProvider, Injector } from '@angular/core';
import type { ReactiveStorage } from '@telperion/reactive-storage';
import { firstValueFrom } from 'rxjs';

import { provideCookieStorage } from './cookie-storage';
import { provideLocalStorage } from './local-storage';
import { provideSessionStorage } from './session-storage';

/**
 * Server-side rendering (Angular SSR/SSG) evaluates the app config and renders in Node, where there is
 * no `window` or `document`. The providers must not touch the browser when they are created, and each
 * rendered app (each root injector) gets its own storage, so nothing leaks from one render into another.
 */
describe('storage providers without a browser (server-side rendering)', () => {
  /** What a provider gives one root injector */
  function resolve(provider: FactoryProvider): unknown {
    return Injector.create({ providers: [provider] }).get(provider.provide);
  }

  const webStorage = (provider: FactoryProvider) => resolve(provider) as ReactiveStorage;
  /** The cookie provider hands out storages per option set */
  const cookieStorage = (provider: FactoryProvider) => (resolve(provider) as { getStore(): ReactiveStorage }).getStore();

  it('runs in Node', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
  });

  it.each([
    ['provideLocalStorage', () => provideLocalStorage('app') as FactoryProvider, webStorage],
    ['provideSessionStorage', () => provideSessionStorage('app') as FactoryProvider, webStorage],
    ['provideCookieStorage', () => provideCookieStorage('app', { path: '/' }) as FactoryProvider, cookieStorage],
  ])('%s creates its storage per app, kept in memory', async (_, provide, storageOf) => {
    const provider = provide();
    const first = storageOf(provider);
    const second = storageOf(provider);

    await first.set('session', 'token', 'abc');

    await expect(firstValueFrom(first.get('session', 'token'))).resolves.toBe('abc');
    await expect(firstValueFrom(second.get('session', 'token'))).resolves.toBeUndefined();
  });
});
