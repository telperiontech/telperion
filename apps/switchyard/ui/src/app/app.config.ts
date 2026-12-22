import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideSseClient, withSseInterceptors, withSseReconnect } from '@telperion/ng-pack/sse-client';

import { routes } from './app.routes';
import { mayHeal, sessionExpiredInterceptor, sessionExpiredSseInterceptor } from './core/auth';
import { Icons } from './core/icons';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideHttpClient(withFetch(), withInterceptors([sessionExpiredInterceptor])),
    provideSseClient(withSseInterceptors(sessionExpiredSseInterceptor), withSseReconnect({ when: mayHeal })),
    provideRouter(routes),
    Icons.provide(),
  ],
};
