import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, createEnvironmentInjector, EnvironmentInjector, Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { fetcherSignal } from './fetcher-signal';

interface Overview {
  packages: number;
}

/** Waits past fetcherSignal's 10 ms option debounce. */
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('fetcherSignal', () => {
  let http: HttpTestingController;
  let injector: Injector;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    injector = TestBed.inject(Injector);
  });

  afterEach(() => http.verify());

  it('requests once and exposes the response', async () => {
    const overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null }, injector);
    await settle();

    http.expectOne('/api/overview').flush({ packages: 3 });
    expect(overview()).toEqual({ packages: 3 });
    expect(overview.loading()).toBe(false);
  });

  it('re-runs the request on reload()', async () => {
    const overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null }, injector);
    await settle();
    http.expectOne('/api/overview').flush({ packages: 1 });

    const reloaded = overview.reload();
    http.expectOne('/api/overview').flush({ packages: 2 });
    await reloaded;

    expect(overview()).toEqual({ packages: 2 });
  });

  it('resolves reload() only once the new response arrived', async () => {
    const overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null }, injector);
    await settle();
    http.expectOne('/api/overview').flush({ packages: 1 });
    await overview.loaded;

    let done = false;
    const reloaded = overview.reload().then(() => (done = true));
    await settle();

    expect(done).toBe(false);
    expect(overview.loading()).toBe(true);

    http.expectOne('/api/overview').flush({ packages: 2 });
    await reloaded;

    expect(done).toBe(true);
    expect(overview()).toEqual({ packages: 2 });
  });

  it('gives a new loaded promise on each read', async () => {
    const overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null }, injector);

    expect(overview.loaded).not.toBe(overview.loaded);

    await settle();
    http.expectOne('/api/overview').flush({ packages: 1 });
  });

  it('resolves loaded when destroyed before the first answer', async () => {
    const scope = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null }, scope);
    const loaded = overview.loaded;

    await settle();
    http.expectOne('/api/overview');
    scope.destroy();

    await expect(loaded).resolves.toBeUndefined();
  });

  it('resolves a reload whose injector is destroyed, whenever that happens', async () => {
    const scope = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null }, scope);

    await settle();
    http.expectOne('/api/overview').flush({ packages: 1 });

    const reloaded = overview.reload();

    http.expectOne('/api/overview');
    scope.destroy();

    await expect(reloaded).resolves.toBeUndefined();
    await expect(overview.reload()).resolves.toBeUndefined();
    await expect(overview.loaded).resolves.toBeUndefined();
  });

  it('sends nothing while skipped, and the request once no longer skipped', async () => {
    const ids = signal<string[]>([]);
    const items = fetcherSignal<string[]>({
      url: '/api/items',
      queryParams: computed(() => ({ ids: ids().join(',') })),
      skip: computed(() => ids().length === 0),
      fallback: [],
    }, injector);
    await settle();
    TestBed.tick();
    await settle();

    http.expectNone(() => true);
    expect(items()).toEqual([]);
    expect(items.loading()).toBe(false);
    await items.reload();
    http.expectNone(() => true);

    ids.set(['a']);
    TestBed.tick();
    await settle();

    http.expectOne('/api/items?ids=a').flush(['A']);
    expect(items()).toEqual(['A']);
  });

  it('re-runs the request on every reloadOn emission', async () => {
    const changes = new Subject<string[]>();
    const overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null, reloadOn: changes }, injector);
    await settle();
    http.expectOne('/api/overview').flush({ packages: 1 });

    changes.next(['js-utils']);
    http.expectOne('/api/overview').flush({ packages: 2 });
    expect(overview()).toEqual({ packages: 2 });

    changes.next(['ng-pack']);
    http.expectOne('/api/overview').flush({ packages: 3 });
    expect(overview()).toEqual({ packages: 3 });
  });

  it('keeps reload() working next to reloadOn', async () => {
    const overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null, reloadOn: new Subject() }, injector);
    await settle();
    http.expectOne('/api/overview').flush({ packages: 1 });

    const reloaded = overview.reload();
    http.expectOne('/api/overview').flush({ packages: 2 });
    await reloaded;

    expect(overview()).toEqual({ packages: 2 });
  });
});
