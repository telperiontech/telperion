import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideBrowserGlobalErrorListeners, provideZonelessChangeDetection, type ApplicationConfig } from '@angular/core';

/** Providers of the lab page. `HttpClient` goes through `fetch`, so the lab's Service Worker answers the demos' requests */
export const labConfig: ApplicationConfig = {
	providers: [provideBrowserGlobalErrorListeners(), provideZonelessChangeDetection(), provideHttpClient(withFetch())],
};
