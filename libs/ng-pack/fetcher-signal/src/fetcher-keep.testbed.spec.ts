import { HttpParams, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, createEnvironmentInjector, EnvironmentInjector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { changedParts, type FetcherKeep, fetcherKeep, type FetcherKeepStep, provideFetcherSignal } from './fetcher-keep';
import { fetcherSignal } from './fetcher-signal';

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('keep of fetcherSignal', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const refuse = (url: string, status = 500) => http.expectOne(url).flush(null, { status, statusText: 'Refused' });

  /** A fetcher that shows item a, and how to go to another one */
  async function setup(keep?: FetcherKeep<string>, injector: EnvironmentInjector = TestBed.inject(EnvironmentInjector)) {
    const id = signal('a');
    const skip = signal(false);
    const item = fetcherSignal<string>({ url: '/items/:id', params: computed(() => ({ id: id() })), fallback: '-', skip, keep }, injector);
    const settled = async () => {
      TestBed.tick();
      await settle();
    };

    await settled();
    expect([item(), item.stale(), item.loading()]).toEqual(['-', false, true]);
    http.expectOne('/items/a').flush('A');
    expect([item(), item.stale(), item.loading()]).toEqual(['A', false, false]);

    return {
      item,
      go: async (next: string) => (id.set(next), settled()),
      skipping: async (next: boolean) => (skip.set(next), settled()),
    };
  }

  // What shows after: a failed reload, a changed request in flight, and its failure
  it.each<[FetcherKeep<string> | undefined, string, string, string]>([
    [undefined, 'A', 'A', '-'],
    ['until-answered', 'A', 'A', '-'],
    ['same-request', 'A', '-', '-'],
    ['until-error', '-', 'A', '-'],
    [() => true, 'A', 'A', 'A'],
  ])('%s', async (keep, reloadFailed, loadingNext, nextFailed) => {
    const { item, go } = await setup(keep);
    let reloaded = item.reload();

    expect([item(), item.stale(), item.loading()]).toEqual(['A', true, true]);
    refuse('/items/a');
    await reloaded;
    expect([item(), item.stale(), item.loading()]).toEqual([reloadFailed, reloadFailed === 'A', false]);
    expect(item.error()).toMatchObject({ status: 500 });

    reloaded = item.reload();
    http.expectOne('/items/a').flush('A');
    await reloaded;
    expect([item(), item.stale(), item.error()]).toEqual(['A', false, null]);

    await go('b');
    expect([item(), item.stale()]).toEqual([loadingNext, loadingNext === 'A']);
    refuse('/items/b');
    expect([item(), item.stale()]).toEqual([nextFailed, nextFailed === 'A']);
  });

  it('compares with the request the value answered, not with the last one', async () => {
    const { item, go } = await setup(({ changed }) => changed.length === 0 || changed.includes('params'));

    await go('b');
    refuse('/items/b');
    expect([item(), item.stale()]).toEqual(['A', true]);

    // Back at the item on screen: the same request again
    await go('a');
    http.expectOne('/items/a').flush('A2');
    expect([item(), item.stale()]).toEqual(['A2', false]);
  });

  it('tells a function what is shown, what changed and why it failed', async () => {
    const steps: FetcherKeepStep<string>[] = [];
    const { go } = await setup(step => (steps.push(step), true));

    await go('b');
    refuse('/items/b', 404);
    expect(steps).toEqual([
      { value: 'A', changed: ['params'], error: null },
      { value: 'A', changed: ['params'], error: expect.objectContaining({ status: 404 }) },
    ]);
  });

  it('shows the fallback while skipped, whatever keep says', async () => {
    const { item, skipping } = await setup(() => true);

    await skipping(true);
    expect([item(), item.stale(), item.loading()]).toEqual(['-', false, false]);
    await skipping(false);
    expect(item()).toBe('-');
    http.expectOne('/items/a').flush('A');
  });

  it('takes the rule of the app, under its own', async () => {
    const app = createEnvironmentInjector(
      [provideFetcherSignal({ keep: step => fetcherKeep['until-answered'](step) && (step.error as { status?: number } | null)?.status !== 401 })],
      TestBed.inject(EnvironmentInjector),
    );
    const { item } = await setup(undefined, app);
    let reloaded = item.reload();

    refuse('/items/a', 503);
    await reloaded;
    expect(item()).toBe('A');
    reloaded = item.reload();
    refuse('/items/a', 401);
    await reloaded;
    expect(item()).toBe('-');

    const own = await setup('until-answered', app);

    reloaded = own.item.reload();
    refuse('/items/a', 401);
    await reloaded;
    expect(own.item()).toBe('A');
  });

  it('lets a new fallback show only while there is no answer', async () => {
    const fallback = signal('one');
    const item = fetcherSignal<string>({ url: '/x', fallback }, TestBed.inject(EnvironmentInjector));

    TestBed.tick();
    expect(item()).toBe('one');
    fallback.set('two');
    TestBed.tick();
    expect(item()).toBe('two');
    await settle();
    http.expectOne('/x').flush('X');
    fallback.set('three');
    TestBed.tick();
    expect(item()).toBe('X');
  });
});

describe('changedParts', () => {
  const request = { url: '/a', method: 'get', headers: {}, body: null, queryParams: {}, params: {} };

  it('compares by content', () => {
    const form = new FormData();

    expect(changedParts({ ...request, queryParams: { q: 'x' } }, { ...request, queryParams: { q: 'x' } })).toEqual([]);
    expect(changedParts({ ...request, queryParams: new HttpParams().set('q', 'x') }, { ...request, queryParams: new HttpParams().set('q', 'x') })).toEqual([]);
    expect(changedParts({ ...request, body: { a: [1] } }, { ...request, url: '/b', body: { a: [2] } })).toEqual(['url', 'body']);
    expect(changedParts({ ...request, body: form }, { ...request, body: form })).toEqual([]);
    expect(changedParts({ ...request, body: form }, { ...request, body: new FormData() })).toEqual(['body']);
  });
});
