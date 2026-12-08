import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideBrowserGlobalErrorListeners, provideZonelessChangeDetection, type ApplicationConfig } from '@angular/core';
import { apiInterceptor, provideApi } from '@telperion/ng-pack/http';
import { provideLocalStorage } from '@telperion/ng-pack/storage-signals';
import { DemoSession } from './demos/demo-session';

/** The demos' localStorage namespace, on the lab's own origin */
export const STORAGE_APP_NAME = 'ng-pack-demo';

/**
 * Providers of the lab page. `HttpClient` goes through `fetch`, so the lab's Service Worker answers
 * the demos' requests; `@@/…` and `@/…` URLs go to its `api/` root, with the http demo's session.
 */
export const labConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideZonelessChangeDetection(),
		provideHttpClient(withFetch(), withInterceptors([apiInterceptor])),
		provideApi({ services: { '': 'api' }, auth: DemoSession }),
		provideLocalStorage(STORAGE_APP_NAME),
	],
};
