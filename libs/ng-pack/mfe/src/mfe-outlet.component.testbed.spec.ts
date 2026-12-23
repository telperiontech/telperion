import { APP_BASE_HREF } from '@angular/common';
import { Component, inject, InjectionToken, PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MfeBootstrap, MfeRemoteModule } from '@telperion/mfe';

import { MfeErrorDirective, MfeLoadingDirective } from './mfe-outlet-templates.directive';
import { MfeOutletComponent } from './mfe-outlet.component';
import { provideMfeOutlet } from './provide-mfe-outlet';

const SHELL = new InjectionToken<string>('SHELL');

@Component({
  imports: [MfeOutletComponent, MfeLoadingDirective, MfeErrorDirective],
  template: `
    @if (shown()) {
      <tng-mfe-outlet [remote]="remote()" [path]="path()">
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
}

@Component({ imports: [MfeOutletComponent], template: `<tng-mfe-outlet remote="calendar" path="calendar" />` })
class Bare {}

describe('MfeOutletComponent', () => {
  const unmount = vi.fn();
  const bootstrap = vi.fn((host: HTMLElement) => {
    host.textContent = 'app';

    return unmount;
  });
  const load = vi.fn<[string], Promise<MfeRemoteModule<string>>>();

  beforeEach(() => {
    [unmount, bootstrap].forEach(mock => mock.mockClear());
    load.mockReset().mockImplementation(async () => ({ bootstrap: bootstrap as MfeBootstrap<string> }));
    TestBed.configureTestingModule({
      providers: [
        { provide: SHELL, useValue: 'services' },
        { provide: APP_BASE_HREF, useValue: '/app' },
        provideMfeOutlet(() => ({ load, context: inject(SHELL) })),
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

    expect(load.mock.calls).toEqual([['calendar']]);
    expect(bootstrap.mock.calls).toEqual([[expect.any(HTMLElement), { basePath: '/app/calendar', context: 'services' }]]);
  });

  it('shows the error template, and tries again from it', async () => {
    load.mockRejectedValueOnce(new Error('offline'));

    const { text, element } = setup();

    await vi.waitFor(() => expect(text()).toBe('offline Retry'));
    element.querySelector('button')!.click();
    await vi.waitFor(() => expect(text()).toBe('app'));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('replaces the remote when an input changes', async () => {
    const { text, page } = setup();

    await vi.waitFor(() => expect(text()).toBe('app'));
    page.remote.set('games');
    page.path.set('play/games');
    await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(2));

    expect(unmount).toHaveBeenCalledTimes(1);
    expect(load.mock.calls).toEqual([['calendar'], ['games']]);
    expect(bootstrap.mock.lastCall).toEqual([expect.any(HTMLElement), { basePath: '/app/play/games', context: 'services' }]);
    await vi.waitFor(() => expect(text()).toBe('app'));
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
    expect(bootstrap.mock.lastCall).toEqual([expect.any(HTMLElement), { basePath: '/calendar', context: 'services' }]);
  });

  it('loads nothing on the server', async () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });

    const { text, fixture } = setup();

    await fixture.whenStable();
    expect(text()).toBe('Loading');
    expect(load).not.toHaveBeenCalled();
  });
});
