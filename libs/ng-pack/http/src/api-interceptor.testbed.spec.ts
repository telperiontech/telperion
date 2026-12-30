import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { inject, Injectable, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Subject } from 'rxjs';

import type { ApiAuth, ApiOptions } from './api-options';
import { apiInterceptor, provideApi } from './provide-api';

@Injectable({ providedIn: 'root' })
class Session implements ApiAuth {
  readonly current = signal<string | null>('old');
  readonly refreshes = new Subject<string>();
  readonly refresh = vi.fn(() => this.refreshes);
  readonly end = vi.fn();

  token() {
    return this.current();
  }
}

@Injectable({ providedIn: 'root' })
class SessionWithoutRefresh implements ApiAuth {
  readonly end = vi.fn();

  token() {
    return 'token';
  }
}

@Injectable({ providedIn: 'root' })
class TokenExpiredSession extends Session {
  expired(error: HttpErrorResponse) {
    return (error.error as { message?: string } | null)?.message === 'TokenExpired';
  }
}

const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };

describe('apiInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;

  function setup(options: Partial<Pick<ApiOptions, 'services' | 'auth'>> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        provideApi({ services: { '': 'https://api.example.com/', billing: 'https://billing.example.com' }, auth: Session, ...options }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  }

  /** Subscribes, so the request is sent, and keeps its outcome */
  function send(url: string) {
    const outcome = { value: undefined as unknown, error: undefined as unknown };

    client.get(url).subscribe({ next: value => (outcome.value = value), error: error => (outcome.error = error) });

    return outcome;
  }

  afterEach(() => http.verify());

  describe('routing', () => {
    beforeEach(() => setup());

    it('sends @@ requests to the default service with the token', () => {
      send('@@/projects?page=2');

      const request = http.expectOne('https://api.example.com/projects?page=2');
      expect(request.request.headers.get('Authorization')).toBe('Bearer old');
      request.flush([]);
    });

    it('sends @@service requests to that service', () => {
      send('@@billing/invoices');

      expect(http.expectOne('https://billing.example.com/invoices').request.headers.get('Authorization')).toBe('Bearer old');
    });

    it('sends @ requests without the token', () => {
      send('@/auth/login');
      send('@billing/plans');

      expect(http.expectOne('https://api.example.com/auth/login').request.headers.has('Authorization')).toBe(false);
      expect(http.expectOne('https://billing.example.com/plans').request.headers.has('Authorization')).toBe(false);
    });

    it('leaves other URLs alone', () => {
      send('/assets/i18n.json');
      send('https://example.com/@@/x');

      http.expectOne('/assets/i18n.json');
      expect(http.expectOne('https://example.com/@@/x').request.headers.has('Authorization')).toBe(false);
    });

    it('fails requests to unknown services', () => {
      const outcome = send('@@shop/cart');

      expect(String(outcome.error)).toContain(`Unknown API service 'shop'`);
    });
  });

  it('waits for an asynchronous base URL', async () => {
    const baseUrl = new Subject<string>();

    setup({ services: { '': () => baseUrl } });
    send('@/health');
    http.expectNone(() => true);

    baseUrl.next('https://api.example.com');
    http.expectOne('https://api.example.com/health');
  });

  describe('expired tokens', () => {
    beforeEach(() => setup());

    it('refreshes once and sends the request again with the new token', async () => {
      const session = TestBed.inject(Session);
      const outcome = send('@@/projects');

      http.expectOne('https://api.example.com/projects').flush(null, UNAUTHORIZED);
      expect(session.refresh).toHaveBeenCalledTimes(1);

      session.current.set('new');
      session.refreshes.next('new');

      const retry = http.expectOne('https://api.example.com/projects');
      expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
      retry.flush(['p']);

      expect(outcome.value).toEqual(['p']);
      expect(session.end).not.toHaveBeenCalled();
    });

    it('shares one refresh between requests that fail together', () => {
      const session = TestBed.inject(Session);

      send('@@/a');
      send('@@/b');
      http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);
      http.expectOne('https://api.example.com/b').flush(null, UNAUTHORIZED);

      expect(session.refresh).toHaveBeenCalledTimes(1);

      session.refreshes.next('new');
      http.expectOne('https://api.example.com/a').flush({});
      http.expectOne('https://api.example.com/b').flush({});
    });

    it('uses a token another request renewed meanwhile without refreshing', () => {
      const session = TestBed.inject(Session);

      send('@@/a');
      session.current.set('renewed');
      http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);

      expect(session.refresh).not.toHaveBeenCalled();
      expect(http.expectOne('https://api.example.com/a').request.headers.get('Authorization')).toBe('Bearer renewed');
    });

    it.each([0, 429, 503])('keeps the session when the refresh gets no answer about it (status %i)', status => {
      const session = TestBed.inject(Session);
      const outcome = send('@@/a');

      http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);
      session.refreshes.error(new HttpErrorResponse({ status }));

      expect((outcome.error as HttpErrorResponse).status).toBe(401);
      expect(session.end).not.toHaveBeenCalled();
    });

    it('ends the session when the refresh fails', () => {
      const session = TestBed.inject(Session);
      const outcome = send('@@/a');

      http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);

      const refreshError = new Error('refresh token revoked');
      session.refreshes.error(refreshError);

      expect(session.end).toHaveBeenCalledWith(refreshError);
      expect((outcome.error as HttpErrorResponse).status).toBe(401);
    });

    it('ends the session when the new token is rejected too', () => {
      const session = TestBed.inject(Session);
      const outcome = send('@@/a');

      http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);
      session.refreshes.next('new');
      http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);

      expect(session.end).toHaveBeenCalledTimes(1);
      expect((outcome.error as HttpErrorResponse).status).toBe(401);
    });

    it('passes other failures and anonymous 401s through', () => {
      const session = TestBed.inject(Session);
      const forbidden = send('@@/a');
      const login = send('@/auth/login');

      http.expectOne('https://api.example.com/a').flush(null, { status: 403, statusText: 'Forbidden' });
      http.expectOne('https://api.example.com/auth/login').flush(null, UNAUTHORIZED);

      expect((forbidden.error as HttpErrorResponse).status).toBe(403);
      expect((login.error as HttpErrorResponse).status).toBe(401);
      expect(session.refresh).not.toHaveBeenCalled();
      expect(session.end).not.toHaveBeenCalled();
    });
  });

  it('ends the session at once without refresh', () => {
    setup({ auth: SessionWithoutRefresh });

    const session = TestBed.inject(SessionWithoutRefresh);
    const outcome = send('@@/a');

    http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);

    expect(session.end).toHaveBeenCalledTimes(1);
    expect((outcome.error as HttpErrorResponse).status).toBe(401);
  });

  it('uses the expired check of the session', async () => {
    setup({ auth: TokenExpiredSession });

    const session = TestBed.inject(TokenExpiredSession);

    send('@@/a');
    http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);
    expect(session.refresh).not.toHaveBeenCalled();

    const retried = firstValueFrom(client.get('@@/b'));
    http.expectOne('https://api.example.com/b').flush({ message: 'TokenExpired' }, UNAUTHORIZED);
    expect(session.refresh).toHaveBeenCalledTimes(1);

    session.refreshes.next('new');
    http.expectOne('https://api.example.com/b').flush({ ok: true });
    await expect(retried).resolves.toEqual({ ok: true });
  });
});

/** A session that renews its token while it is constructed, through the API it authenticates */
@Injectable({ providedIn: 'root' })
class RefreshingSession implements ApiAuth {
  readonly #http = inject(HttpClient);
  readonly current = signal<string | null>(null);
  readonly end = vi.fn();

  constructor() {
    this.#http.post<{ token: string }>('@/auth/refresh', null).subscribe(({ token }) => this.current.set(token));
  }

  token() {
    return this.current();
  }
}

describe('apiInterceptor with a session that sends requests while constructed', () => {
  it('resolves the session on its first authenticated request', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        provideApi({ services: { '': 'https://api.example.com/' }, auth: RefreshingSession }),
      ],
    });

    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(RefreshingSession);
    http.expectOne('https://api.example.com/auth/refresh').flush({ token: 'fresh' });

    TestBed.inject(HttpClient).get('@@/boards').subscribe();

    const request = http.expectOne('https://api.example.com/boards');

    expect(request.request.headers.get('Authorization')).toBe('Bearer fresh');
    request.flush([]);
    http.verify();
  });
});
