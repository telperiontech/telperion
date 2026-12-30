import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, inject, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { createSession } from '@telperion/app-kit/session';
import { BehaviorSubject, filter, firstValueFrom, Subject } from 'rxjs';

import { nextUrl } from './next-url';
import { facetGuard, noSessionGuard, sessionGuard } from './session-guards';
import { sessionInterceptor } from './session-interceptor';
import { sessionSignal } from './session-signal';

interface Grant {
  readonly user: string;
  readonly token: string;
}

@Component({ template: '' })
class Page {}

const ada: Grant = { user: 'ada', token: 'old' };
const UNKNOWN = Symbol('unknown');

/** A session whose store the spec writes; it stays unknown until then */
function open(saved: Grant | null | typeof UNKNOWN = UNKNOWN) {
  const saved$ = new BehaviorSubject(saved);
  const recent$ = new Subject<object | null>();
  const session = createSession({
    source: {
      data$: saved$.pipe(filter((data): data is Grant | null => data !== UNKNOWN)),
      write: (data: Grant | null) => saved$.next(data),
    },
    identity: ({ user }) => user,
    renew: async grant => ({ ...grant, token: 'new' }),
    facets: { recent: () => recent$ },
  });

  return { session, saved$, recent$ };
}

describe('nextUrl', () => {
  it('keeps an address of this app only', () => {
    const next = (url: string | null) => nextUrl(url, '/home');

    expect(['/a?b=1#c', '//evil.example', '/\\evil.example', 'https://evil.example', 'a', '', null].map(next))
      .toEqual(['/a?b=1#c', '/home', '/home', '/home', '/home', '/home', '/home']);
  });

  it.each(['\t', '\n', '\r', '\r\n', '%09', '%0a'])('refuses %j between two slashes, which browsers drop', dropped => {
    expect(nextUrl(`/${dropped}/evil.example`, '/home')).toBe('/home');
  });
});

describe('sessionSignal', () => {
  it('follows the session', () => {
    const { session, saved$ } = open();
    const state = TestBed.runInInjectionContext(() => sessionSignal(session));

    expect(state()).toEqual({ status: 'unknown', error: null });
    saved$.next(ada);
    expect(state()).toMatchObject({ status: 'active', data: ada });
  });
});

describe('session guards', () => {
  const setup = (saved?: Grant | null) => {
    const opened = open(saved);
    const SESSION = new InjectionToken<typeof opened.session>('session', { factory: () => opened.session });
    TestBed.configureTestingModule({
      providers: [provideRouter([
        { path: 'account', component: Page, canActivate: [sessionGuard(() => inject(SESSION), { otherwise: '/sign-in?lang=tr' })] },
        { path: 'keys', component: Page, canActivate: [facetGuard(opened.session, 'recent', { otherwise: '/confirm' })] },
        { path: 'elsewhere', component: Page, canActivate: [sessionGuard(opened.session, { otherwise: next => inject(Router).parseUrl(`/confirm?from=${next}`) })] },
        { path: 'sign-in', component: Page, canActivate: [noSessionGuard(opened.session, { otherwise: '/' })] },
        { path: 'confirm', component: Page },
        { path: '', component: Page },
      ])],
    });

    const router = TestBed.inject(Router);

    return { ...opened, router, go: async (url: string) => (await router.navigateByUrl(url), router.url) };
  };

  it('wait while the session is unknown', async () => {
    const { go, router, saved$ } = setup();
    const going = go('/account');
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(router.url).toBe('/');

    saved$.next(ada);
    expect(await going).toBe('/account');
  });

  it('send people without a session away, with the wanted page', async () => {
    const { go } = setup(null);

    expect(await go('/account?tab=2')).toBe('/sign-in?lang=tr&next=%2Faccount%3Ftab%3D2');
    expect(await go('/elsewhere')).toBe('/confirm?from=%2Felsewhere');
  });

  it('send people with a session away from the sign-in page, never to another site', async () => {
    const { go } = setup(ada);

    expect(await go('/sign-in?next=%2Faccount')).toBe('/account');
    expect(await go('/sign-in?next=%2F%2Fevil.example')).toBe('/');
  });

  it('wait for a facet and open the page only with it', async () => {
    const { go, recent$, session } = setup(ada);
    session.state$.subscribe();

    const going = go('/keys');
    await new Promise(resolve => setTimeout(resolve, 20));
    recent$.next(null);
    expect(await going).toBe('/confirm?next=%2Fkeys');

    recent$.next({});
    expect(await go('/keys')).toBe('/keys');
  });
});

describe('sessionInterceptor', () => {
  const setup = (saved: Grant | null) => {
    const opened = open(saved);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([sessionInterceptor(({ url }) => (url.startsWith('/api/') ? opened.session : null), {
          token: ({ token }) => token,
          readRefusal: ({ status, code }) => (code === 'recent' ? 'recent' : status === 401 ? 'session' : undefined),
        })])),
        provideHttpClientTesting(),
      ],
    });

    return { ...opened, client: TestBed.inject(HttpClient), http: TestBed.inject(HttpTestingController) };
  };
  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  it('adds the token, renews it once refused and sends again', async () => {
    const { client, http } = setup(ada);
    const answer = firstValueFrom(client.get('/api/me'));
    const first = http.expectOne('/api/me');
    expect(first.request.headers.get('Authorization')).toBe('Bearer old');
    first.flush(null, unauthorized);

    const second = await vi.waitFor(() => http.expectOne('/api/me'));
    expect(second.request.headers.get('Authorization')).toBe('Bearer new');
    second.flush({ name: 'Ada' });
    await expect(answer).resolves.toEqual({ name: 'Ada' });
  });

  it('gives no token to other addresses, nor without a session', () => {
    const { client, http, saved$ } = setup(ada);

    client.get('https://other.example/x').subscribe();
    expect(http.expectOne('https://other.example/x').request.headers.has('Authorization')).toBe(false);

    saved$.next(null);
    client.get('/api/plans').subscribe();
    expect(http.expectOne('/api/plans').request.headers.has('Authorization')).toBe(false);
  });

  it('tells which facet is missing', async () => {
    const { client, http, session, recent$ } = setup(ada);
    const recent = TestBed.runInInjectionContext(() => sessionSignal(session));
    recent$.next({});

    const answer = firstValueFrom(client.delete('/api/keys/1')).catch((error: unknown) => error);

    http.expectOne('/api/keys/1').flush({ code: 'recent' }, unauthorized);

    expect(await answer).toBeInstanceOf(HttpErrorResponse);
    expect(recent()).toMatchObject({ status: 'active', facets: { recent: null } });
    http.verify();
  });
});
