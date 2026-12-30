import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, EnvironmentInjector, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { type FetcherKeep, type FetcherKeepStep, keepRule, provideFetcherSignal } from './fetcher-keep';
import { fetcherSignal } from './fetcher-signal';
import { everyOf, inherited, sameRequest, untilAnswered, untilError } from './keep-rules';

const step = (status?: number, changed: FetcherKeepStep['changed'] = []): FetcherKeepStep => ({
  value: 'A',
  changed,
  error: status === undefined ? null : new HttpErrorResponse({ status }),
});
/** The injector of an app, or of a route in it, with these providers */
const within = (providers: Provider[], parent: EnvironmentInjector = TestBed.inject(EnvironmentInjector)) => createEnvironmentInjector(providers, parent);
const REFUSED = [401, 403, 404];

describe('keep rules', () => {
  // Kept after: a reload that starts, fails with 500, fails with 401; another item that starts, and fails with 500
  const steps = [step(), step(500), step(401), step(undefined, ['params']), step(500, ['params'])];

  it.each<[string, FetcherKeep | undefined, boolean[]]>([
    ['the app\'s, without one', undefined, [true, true, false, true, false]],
    ['a name replaces it', 'until-answered', [true, true, true, true, false]],
    ['untilAnswered() replaces it', untilAnswered(), [true, true, true, true, false]],
    ['sameRequest() replaces it', sameRequest(), [true, true, true, false, false]],
    ['sameRequest() with exceptions', sameRequest({ except: [401] }), [true, true, false, false, false]],
    ['untilError()', untilError(), [true, false, false, true, false]],
    ['inherited()', inherited(), [true, true, false, true, false]],
    ['inherited() with one more exception', inherited({ except: [500] }), [true, false, false, true, false]],
    ['everyOf() with a name', everyOf(inherited(), 'same-request'), [true, true, false, false, false]],
    ['a function that asks the inherited one', (at, app) => app(at) || at.changed.length > 0, [true, true, false, true, true]],
  ])('%s', (_, keep, expected) => {
    const app = within([provideFetcherSignal({ keep: untilAnswered({ except: REFUSED }) })]);

    expect(steps.map(keepRule(keep, app))).toEqual(expected);
  });

  it('takes a function of the error for the exceptions', () => {
    const refused = (error: Error) => error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500 && error.status !== 429;
    const keeps = keepRule(untilAnswered({ except: refused }), within([]));

    expect([410, 422, 429, 503].map(status => keeps(step(status)))).toEqual([false, false, true, true]);
  });

  it('excepts statuses of answers only, not other errors', () => {
    const keeps = keepRule(untilAnswered({ except: [401] }), within([]));

    expect(keeps({ ...step(), error: Object.assign(new Error('Not an answer'), { status: 401 }) })).toBe(true);
  });

  it('inherits the default without a rule of the app', () => {
    expect(steps.map(keepRule(inherited(), within([])))).toEqual([true, true, true, true, false]);
  });

  it('lets a route build on the app, and pages on the route', () => {
    const app = within([provideFetcherSignal({ keep: untilAnswered({ except: [401] }) })]);
    const route = within([provideFetcherSignal({ keep: inherited({ except: [410] }) })], app);
    const keptAfter = (keep: FetcherKeep, injector: EnvironmentInjector) => [401, 410, 423, 500].filter(status => keepRule(keep, injector)(step(status)));

    expect(keptAfter(inherited(), app)).toEqual([410, 423, 500]);
    expect(keptAfter(inherited(), route)).toEqual([423, 500]);
    expect(keptAfter(inherited({ except: [423] }), route)).toEqual([500]);
  });

  it('leaves the rule as it is when a provider sets none', () => {
    const app = within([provideFetcherSignal({ keep: 'until-error' })]);

    expect(keepRule(undefined, within([provideFetcherSignal({})], app))(step(500))).toBe(false);
  });

  it('empties a page of one item after a 401, by the rule of the app', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });

    const http = TestBed.inject(HttpTestingController);
    const app = within([provideFetcherSignal({ keep: untilAnswered({ except: REFUSED }) })]);
    const item = fetcherSignal<string>({ url: '/items/1', fallback: '-', keep: everyOf(inherited(), sameRequest()) }, app);
    const reload = async (status: number) => {
      const reloaded = item.reload();

      http.expectOne('/items/1').flush(null, { status, statusText: 'Failed' });
      await reloaded;

      return item();
    };

    await new Promise(resolve => setTimeout(resolve, 20));
    http.expectOne('/items/1').flush('A');
    expect(await reload(503)).toBe('A');
    expect(await reload(401)).toBe('-');
  });
});
