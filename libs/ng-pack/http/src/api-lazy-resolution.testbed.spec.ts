import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import type { ApiAuth, ApiOptions } from './api-options';
import { apiInterceptor, provideApi } from './provide-api';

/** Loads the config with an anonymous request in a field initializer, as `fetcherSignal` does */
@Injectable({ providedIn: 'root' })
class Config {
  readonly loaded = inject(HttpClient).get('@/config').subscribe();
}

/** Loads the profile with an authenticated request in its constructor */
@Injectable({ providedIn: 'root' })
class Profile {
  constructor() {
    inject(HttpClient).get('@@/me').subscribe();
  }
}

/** An `ApiAuth` that depends on services sending requests while they are created */
@Injectable({ providedIn: 'root' })
class Session implements ApiAuth {
  readonly config = inject(Config);
  readonly profile = inject(Profile);

  token() {
    return 'token';
  }
}

/** A microtask and more: a retried resolution has run */
const settled = () => new Promise(resolve => setTimeout(resolve));

describe('provideApi lazy resolution', () => {
  let http: HttpTestingController;

  function setup(options: Partial<Pick<ApiOptions, 'services' | 'auth'>> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        provideApi({ services: { '': 'https://api.example.com' }, auth: Session, ...options }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  afterEach(() => http.verify());

  it('creates an ApiAuth whose dependencies send requests while they are created', async () => {
    setup();

    const session = TestBed.inject(Session);

    expect(session).toBeInstanceOf(Session);
    expect(http.expectOne('https://api.example.com/config').request.headers.has('Authorization')).toBe(false);

    await settled();
    expect(http.expectOne('https://api.example.com/me').request.headers.get('Authorization')).toBe('Bearer token');
  });

  it('creates the ApiAuth when the first @@ request needs it', async () => {
    setup();
    TestBed.inject(HttpClient).get('@@/projects').subscribe();

    http.expectOne('https://api.example.com/config');
    await settled();
    expect(http.expectOne('https://api.example.com/me').request.headers.get('Authorization')).toBe('Bearer token');
    expect(http.expectOne('https://api.example.com/projects').request.headers.get('Authorization')).toBe('Bearer token');
  });

  it('injects the ApiAuth once, and not for @ requests', () => {
    const created = vi.fn();
    const auth = new InjectionToken<ApiAuth>('auth', {
      factory: () => {
        created();

        return { token: () => 'token' };
      },
    });

    setup({ auth });

    const client = TestBed.inject(HttpClient);

    client.get('@/health').subscribe();
    http.expectOne('https://api.example.com/health');
    expect(created).not.toHaveBeenCalled();

    client.get('@@/a').subscribe();
    client.get('@@/b').subscribe();
    http.expectOne('https://api.example.com/a');
    http.expectOne('https://api.example.com/b');
    expect(created).toHaveBeenCalledTimes(1);
  });

  it('calls a service factory once, when the service is first used, in the injection context', () => {
    const BASE_URL = new InjectionToken<string>('BASE_URL', { factory: () => 'https://billing.example.com' });
    const billing = vi.fn(() => inject(BASE_URL));
    const unused = vi.fn(() => 'https://unused.example.com');

    setup({ services: { '': 'https://api.example.com', billing, unused } });

    const client = TestBed.inject(HttpClient);

    expect(billing).not.toHaveBeenCalled();

    client.get('@billing/plans').subscribe();
    client.get('@billing/prices').subscribe();
    http.expectOne('https://billing.example.com/plans');
    http.expectOne('https://billing.example.com/prices');

    expect(billing).toHaveBeenCalledTimes(1);
    expect(unused).not.toHaveBeenCalled();
  });

  it('fails every @@ request with why the ApiAuth could not be created, not with a circular dependency', async () => {
    const auth = new InjectionToken<ApiAuth>('auth', {
      factory: () => {
        throw new Error('no session storage');
      },
    });

    setup({ auth });

    const client = TestBed.inject(HttpClient);
    const failed = vi.fn();

    client.get('@@/a').subscribe({ error: failed });
    await settled();
    client.get('@@/b').subscribe({ error: failed });
    await settled();

    expect(failed.mock.calls.map(([error]) => String(error))).toEqual(['Error: no session storage', 'Error: no session storage']);

    client.get('@/health').subscribe();
    http.expectOne('https://api.example.com/health');
  });
});
