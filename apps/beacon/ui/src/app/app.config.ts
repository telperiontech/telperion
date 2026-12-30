import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideSseClient, withSseInterceptors } from '@telperion/ng-pack/sse-client';
import { provideLocalStorage } from '@telperion/ng-pack/storage-signals';
import { provideErrorMessages } from '@telperion/ng-pack/utils';

import { routes } from './app.routes';
import { sessionExpiredInterceptor, sessionExpiredSseInterceptor } from './core/auth';
import { apiErrors } from './core/errors';
import { Icons } from './core/icons';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideHttpClient(withFetch(), withInterceptors([sessionExpiredInterceptor])),
    provideErrorMessages({ errors: apiErrors, fallback: 'Beacon did not answer.' }),
    provideSseClient(withSseInterceptors(sessionExpiredSseInterceptor)),
    provideLocalStorage('beacon'),
    Icons.provide(),
    provideRouter(routes, withComponentInputBinding()),
  ],
};
