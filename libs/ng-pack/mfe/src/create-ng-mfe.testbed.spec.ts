import { APP_BASE_HREF } from '@angular/common';
import { Component, DestroyRef, inject, InjectionToken, provideEnvironmentInitializer } from '@angular/core';
import { provideRouter, RouterOutlet } from '@angular/router';

import { createNgMfe } from './create-ng-mfe';

const SHELL = new InjectionToken<{ name: string; destroyed: () => void }>('SHELL');
const HOST = new InjectionToken<HTMLElement>('HOST');

@Component({ selector: 'tng-test-calendar', imports: [RouterOutlet], template: '{{ shell.name }} at {{ base }} <router-outlet />' })
class Calendar {
  readonly shell = inject(SHELL);
  readonly base = inject(APP_BASE_HREF);
  readonly host = inject(HOST);

  constructor() {
    inject(DestroyRef).onDestroy(this.shell.destroyed);
  }
}

@Component({ template: 'home' })
class Home {}

@Component({ selector: '[tngTestPlain], tng-test-other', template: 'plain' })
class Plain {}

@Component({ selector: 'tng-test-broken', template: '' })
class Broken {
  constructor() {
    throw new Error('broken');
  }
}

describe('createNgMfe', () => {
  const destroyed = vi.fn();
  const context = { name: 'Acme', destroyed };
  let host: HTMLElement;

  beforeEach(() => {
    destroyed.mockReset();
    host = document.createElement('div');
    document.body.append(host);
    history.replaceState(null, '', '/app/calendar');
  });

  afterEach(() => {
    host.remove();
    history.replaceState(null, '', '/');
  });

  const calendar = createNgMfe<typeof context>(Calendar, ({ context: shell, host: element }) => ({
    providers: [
      provideRouter([{ path: '', component: Home }]),
      { provide: SHELL, useValue: shell },
      { provide: HOST, useValue: element },
    ],
  }));

  it('starts the root component in the host, with what the shell passes and its router below the base path', async () => {
    const unmount = await calendar(host, { basePath: '/app/calendar', context });

    await vi.waitFor(() => expect(host.textContent).toBe('Acme at /app/calendar home'));
    expect([...host.children].map(({ localName }) => localName)).toEqual(['tng-test-calendar']);
    // Angular's router writes the empty route with a slash
    expect(location.pathname).toBe('/app/calendar/');
    await unmount();
  });

  it('destroys the application and removes its element on unmount', async () => {
    const unmount = await calendar(host, { basePath: '/app/calendar', context });

    expect(destroyed).not.toHaveBeenCalled();
    await unmount();
    expect(destroyed).toHaveBeenCalledTimes(1);
    expect(host.childNodes).toHaveLength(0);
  });

  it('runs an application of its own for every mount', async () => {
    const [first, second] = await Promise.all([
      calendar(host, { basePath: '/app/calendar', context: { ...context, name: 'one' } }),
      calendar(host, { basePath: '/app/calendar', context: { ...context, name: 'two' } }),
    ]);

    await vi.waitFor(() => expect(host.children[1]?.textContent).toContain('two'));
    await first();
    expect(host.children).toHaveLength(1);
    expect(host.textContent).toContain('two');
    await second();
  });

  it('needs no config, and uses a div for a selector without a tag', async () => {
    const unmount = await createNgMfe(Plain)(host, { basePath: '/', context: null });

    await vi.waitFor(() => expect(host.innerHTML).toMatch(/^<div[^>]*>plain<\/div>$/));
    await unmount();
  });

  it('destroys the application when the root component fails', async () => {
    const appDestroyed = vi.fn();
    const broken = createNgMfe(Broken, () => ({
      providers: [provideEnvironmentInitializer(() => void inject(DestroyRef).onDestroy(appDestroyed))],
    }));

    await expect(async () => broken(host, { basePath: '/', context: null })).rejects.toThrow('broken');
    expect(appDestroyed).toHaveBeenCalledTimes(1);
    expect(host.childNodes).toHaveLength(0);
  });
});
