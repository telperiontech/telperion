import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideSseClient } from '@telperion/ng-pack/sse-client';
import { provideLocalStorage } from '@telperion/ng-pack/storage-signals';

import { routes } from './app.routes';
import { sessionExpiredInterceptor } from './core/auth';
import { Icons } from './core/icons';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideHttpClient(withFetch(), withInterceptors([sessionExpiredInterceptor])),
    provideSseClient(),
    provideLocalStorage('beacon'),
    Icons.provide(),
    provideRouter(routes, withComponentInputBinding()),
  ],
};
