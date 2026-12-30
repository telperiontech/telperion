import { APP_BASE_HREF } from '@angular/common';
import { Component, ErrorHandler, inject, InjectionToken, PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import type { MfeProps, MfeRemoteModule } from '@telperion/mfe';

import { MfeErrorDirective, MfeLoadingDirective } from './mfe-outlet-templates.directive';
import { MfeOutletComponent } from './mfe-outlet.component';
import { type MfeOutletMount, provideMfeOutlet } from './provide-mfe-outlet';

const SHELL = new InjectionToken<string>('SHELL');

@Component({
  imports: [MfeOutletComponent, MfeLoadingDirective, MfeErrorDirective],
  template: `
    @if (shown()) {
      <tng-mfe-outlet [remote]="remote()" [path]="path()" [data]="data()" [part]="part()">
        <ng-template tngMfeLoading>Loading</ng-template>
        <ng-template tngMfeError let-error let-retry="retry">{{ $any(error).message }} <button (click)="retry()">Retry</button></ng-template>
      </tng-mfe-outlet>
    }
  `,
})
class Page {
  readonly shown = signal(true);
  readonly remote = signal('calendar');
  readonly path = signal('calendar');
  readonly data = signal<unknown>(undefined);
  readonly part = signal(false);
}

@Component({ imports: [MfeOutletComponent], template: `<tng-mfe-outlet remote="calendar" path="calendar" />` })
class Bare {}

describe('MfeOutletComponent', () => {
  const unmount = vi.fn();
  const bootstrap = vi.fn((host: HTMLElement, _: MfeProps<string>) => {
    host.textContent = 'app';

    return unmount;
  });
  const load = vi.fn<(remote: string, signal: AbortSignal) => Promise<MfeRemoteModule<string>>>();
  const errors = { handleError: vi.fn() };
  const context = vi.fn((_: MfeOutletMount, services: string) => services);
  const loaded = () => load.mock.calls.map(([remote]) => remote);

  beforeEach(() => {
    [unmount, bootstrap, context, errors.handleError].forEach(mock => mock.mockClear());
    load.mockReset().mockImplementation(async () => ({ bootstrap }));
    TestBed.configureTestingModule({
      providers: [
        { provide: SHELL, useValue: 'services' },
        { provide: APP_BASE_HREF, useValue: '/app' },
        { provide: ErrorHandler, useValue: errors },
        provideMfeOutlet(() => {
          const services = inject(SHELL);

          return { load, contexts: { 1: mount => context(mount, services) } };
        }),
      ],
    });
  });

  function setup() {
    const fixture = TestBed.createComponent(Page);
    const text = () => (fixture.nativeElement as HTMLElement).textContent?.trim();

    return { fixture, page: fixture.componentInstance, text, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the loading template, then the remote, mounted below the app with its context', async () => {
    const { text, fixture } = setup();

    fixture.detectChanges();
    expect(text()).toBe('Loading');
    await vi.waitFor(() => expect(text()).toBe('app'));

    expect(loaded()).toEqual(['calendar']);
    expect(bootstrap.mock.lastCall![1]).toMatchObject({ basePath: '/app/calendar', context: 'services' });
  });

  it('shows the error template, and tries again from it', async () => {
    load.mockRejectedValueOnce(new Error('offline'));

    const { text, element } = setup();

    await vi.waitFor(() => expect(text()).toBe('offline Retry'));
    element.querySelector('button')!.click();
    await vi.waitFor(() => expect(text()).toBe('app'));
    expect(load).toHaveBeenCalledTimes(2);
    // Reported once, and nothing for the mount that worked
    expect(errors.handleError.mock.calls).toEqual([[new Error('offline')]]);
  });

  it('replaces the remote when an input changes', async () => {
    const { text, page } = setup();

    await vi.waitFor(() => expect(text()).toBe('app'));
    page.remote.set('games');
    page.path.set('play/games');
    await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(2));

    expect(unmount).toHaveBeenCalledTimes(1);
    expect(loaded()).toEqual(['calendar', 'games']);
    expect(bootstrap.mock.lastCall![1]).toMatchObject({ basePath: '/app/play/games', context: 'services' });
    await vi.waitFor(() => expect(text()).toBe('app'));
  });

  it('makes the context from what the outlet was given, and mounts again for other data', async () => {
    const { page } = setup();

    page.data.set({ room: 7 });
    await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(1));
    expect(context.mock.lastCall![0]).toMatchObject({ remote: 'calendar', basePath: '/app/calendar', data: { room: 7 } });
    page.data.set({ room: 8 });
    await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(2));
    expect(context.mock.lastCall![0]).toMatchObject({ data: { room: 8 } });
  });

  it('shows the title of the remote, but not that of a part', async () => {
    const { page } = setup();

    await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(1));
    bootstrap.mock.lastCall![1].setTitle('Week');
    expect(TestBed.inject(Title).getTitle()).toBe('Week');

    page.part.set(true);
    await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(2));
    bootstrap.mock.lastCall![1].setTitle('Side panel');
    expect(TestBed.inject(Title).getTitle()).toBe('Week');
  });

  it('unmounts the remote with the outlet', async () => {
    const { text, page } = setup();

    await vi.waitFor(() => expect(text()).toBe('app'));
    page.shown.set(false);
    await vi.waitFor(() => expect(text()).toBe(''));
    expect(unmount).toHaveBeenCalledTimes(1);
  });

  it('shows nothing for a state without a template', async () => {
    load.mockRejectedValue(new Error('offline'));

    const fixture = TestBed.createComponent(Bare);

    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve));
    await fixture.whenStable();
    expect(load).toHaveBeenCalledTimes(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toBe('');
  });

  it('gives an absolute path in an app without a base path', async () => {
    TestBed.overrideProvider(APP_BASE_HREF, { useValue: null });
    TestBed.createComponent(Bare);

    await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(1));
    expect(bootstrap.mock.lastCall![1]).toMatchObject({ basePath: '/calendar', context: 'services' });
  });

  it('loads nothing on the server', async () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });

    const { text, fixture } = setup();

    await fixture.whenStable();
    expect(text()).toBe('Loading');
    expect(load).not.toHaveBeenCalled();
  });
});
