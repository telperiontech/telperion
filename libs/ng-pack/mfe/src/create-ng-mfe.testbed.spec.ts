import { APP_BASE_HREF } from '@angular/common';
import { Component, DestroyRef, inject, InjectionToken, provideEnvironmentInitializer } from '@angular/core';
import { provideRouter, RouterOutlet } from '@angular/router';
import { fakeShell } from '@telperion/mfe/testing';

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
  });

  afterEach(() => {
    host.remove();
  });

  const calendar = createNgMfe<typeof context>(Calendar, ({ context: shell, host: element }) => ({
    providers: [
      provideRouter([{ path: '', component: Home }]),
      { provide: SHELL, useValue: shell },
      { provide: HOST, useValue: element },
    ],
  }));

  it('starts the root component in the host, with what the shell passes and its router below the base path', async () => {
    const shell = fakeShell({ basePath: '/app/calendar', context });
    const unmount = await calendar(host, shell.props);

    await vi.waitFor(() => expect(host.textContent).toBe('Acme at /app/calendar home'));
    expect([...host.children].map(({ localName }) => localName)).toEqual(['tng-test-calendar']);
    // The slash Angular writes for the empty route is nothing the shell hears of
    expect(shell.history).toEqual(['/app/calendar']);
    await unmount();
  });

  it('destroys the application and removes its element on unmount', async () => {
    const unmount = await calendar(host, fakeShell({ basePath: '/app/calendar', context }).props);

    expect(destroyed).not.toHaveBeenCalled();
    await unmount();
    expect(destroyed).toHaveBeenCalledTimes(1);
    expect(host.childNodes).toHaveLength(0);
  });

  it('runs an application of its own for every mount', async () => {
    const [first, second] = await Promise.all([
      calendar(host, fakeShell({ basePath: '/app/calendar', context: { ...context, name: 'one' } }).props),
      calendar(host, fakeShell({ basePath: '/app/calendar', context: { ...context, name: 'two' } }).props),
    ]);

    await vi.waitFor(() => expect(host.children[1]?.textContent).toContain('two'));
    await first();
    expect(host.children).toHaveLength(1);
    expect(host.textContent).toContain('two');
    await second();
  });

  it('needs no config, and uses a div for a selector without a tag', async () => {
    const unmount = await createNgMfe(Plain)(host, fakeShell({ context: null }).props);

    await vi.waitFor(() => expect(host.innerHTML).toMatch(/^<div[^>]*>plain<\/div>$/));
    await unmount();
  });

  it('destroys the application when the root component fails', async () => {
    const appDestroyed = vi.fn();
    const broken = createNgMfe(Broken, () => ({
      providers: [provideEnvironmentInitializer(() => void inject(DestroyRef).onDestroy(appDestroyed))],
    }));

    await expect(async () => broken(host, fakeShell({ context: null }).props)).rejects.toThrow('broken');
    expect(appDestroyed).toHaveBeenCalledTimes(1);
    expect(host.childNodes).toHaveLength(0);
  });
});
