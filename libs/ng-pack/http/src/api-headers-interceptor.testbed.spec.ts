import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { inject, Injectable, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { apiHeadersInterceptor } from './api-headers-interceptor';

@Injectable({ providedIn: 'root' })
class ActiveTenant {
  readonly headers = signal<Record<string, string>>({ 'X-Tenant-Id': 't1' });
}

describe('apiHeadersInterceptor', () => {
  const setup = (options: Omit<Parameters<typeof apiHeadersInterceptor>[0], 'headers'> = {}) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiHeadersInterceptor({ headers: () => inject(ActiveTenant).headers(), ...options })])),
        provideHttpClientTesting(),
      ],
    });

    return { http: TestBed.inject(HttpClient), backend: TestBed.inject(HttpTestingController) };
  };
  const header = (backend: HttpTestingController, url: string) => backend.expectOne(url).request.headers.get('X-Tenant-Id');

  it('adds the headers to authenticated requests of the default service', () => {
    const { http, backend } = setup();

    http.get('@@/projects').subscribe();
    expect(header(backend, '@@/projects')).toBe('t1');
  });

  it('leaves other services, anonymous requests and full URLs alone', () => {
    const { http, backend } = setup();

    http.get('@@billing/invoices').subscribe();
    http.get('@/auth/login').subscribe();
    http.get('https://example.com/a').subscribe();
    expect(header(backend, '@@billing/invoices')).toBeNull();
    expect(header(backend, '@/auth/login')).toBeNull();
    expect(header(backend, 'https://example.com/a')).toBeNull();
  });

  it('picks the service and the access of the requests', () => {
    const { http, backend } = setup({ service: 'billing', authenticated: false });

    http.get('@billing/plans').subscribe();
    http.get('@@billing/invoices').subscribe();
    expect(header(backend, '@billing/plans')).toBe('t1');
    expect(header(backend, '@@billing/invoices')).toBeNull();
  });

  it('reads the headers for each request', () => {
    const { http, backend } = setup();

    http.get('@@/a').subscribe();
    expect(header(backend, '@@/a')).toBe('t1');

    TestBed.inject(ActiveTenant).headers.set({});
    http.get('@@/b').subscribe();
    expect(header(backend, '@@/b')).toBeNull();
  });
});
