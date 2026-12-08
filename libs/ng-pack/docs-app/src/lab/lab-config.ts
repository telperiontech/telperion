import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideBrowserGlobalErrorListeners, provideZonelessChangeDetection, type ApplicationConfig } from '@angular/core';
import { provideLocalStorage } from '@telperion/ng-pack/storage-signals';

/** The demos' localStorage namespace, on the lab's own origin */
export const STORAGE_APP_NAME = 'ng-pack-demo';

/**
 * Providers of the lab page. `HttpClient` goes through `fetch`, so the lab's Service Worker answers
 * the demos' requests.
 */
export const labConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideZonelessChangeDetection(),
		provideHttpClient(withFetch()),
		provideLocalStorage(STORAGE_APP_NAME),
	],
};
