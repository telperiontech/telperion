import type { DemoCopy } from '../demo-copy';

export const HTTP_COPY: DemoCopy = {
	title: 'One refresh for three requests',
	code: `provideHttpClient(withFetch(), withInterceptors([apiInterceptor])),
provideApi({ services: { '': 'api' }, auth: DemoSession }),

// DemoSession implements ApiAuth
readonly token = signal<string | null>(null);
refresh() {
  return this.#http.post<{ token: string }>('@/auth/refresh', null).pipe(map(({ token }) => token), tap((token) => this.token.set(token)));
}

readonly load = actionSignal({
  request: (_: void, { http }) => forkJoin({ profile: http.get('@@/profile'), projects: http.get('@@/projects'), invoices: http.get('@@/invoices') }),
});`,
};
