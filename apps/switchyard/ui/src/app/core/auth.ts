import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SseInterceptorFn, SseResponseError } from '@telperion/ng-pack/sse-client';
import { catchError, map, of, tap } from 'rxjs';

/** Lets a route through with a valid session, otherwise sends the browser to /login. */
export const authGuard: CanActivateFn = () => {
  const login = inject(Router).createUrlTree(['/login']);

  return inject(HttpClient)
    .get<{ authenticated: boolean }>('/api/session')
    .pipe(
      map(session => session.authenticated || login),
      catchError(() => of(login)),
    );
};

/** A 401 from the API (an expired session) leads to the login page. */
export const sessionExpiredInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const expired = (err: unknown) => err instanceof HttpErrorResponse && err.status === 401 && !req.url.endsWith('/api/login');

  return next(req).pipe(tap({ error: (err: unknown) => expired(err) && router.navigate(['/login']) }));
};

/** The same for the event stream, when it connects again. */
export const sessionExpiredSseInterceptor: SseInterceptorFn = (req, next) => {
  const router = inject(Router);
  const expired = (err: unknown) => err instanceof SseResponseError && err.status === 401;

  return next(req).pipe(tap({ error: (err: unknown) => expired(err) && router.navigate(['/login']) }));
};

/** A stream connects again after everything that may heal: a lost network, a server or proxy that is restarting. */
export const mayHeal = (err: unknown): boolean => !(err instanceof SseResponseError) || err.status >= 500;
