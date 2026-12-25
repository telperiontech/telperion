import { bootstrapApplication } from '@angular/platform-browser';
import { provideSseClient } from '@telperion/ng-pack/sse-client';
import { provideLocalStorage } from '@telperion/ng-pack/storage-signals';

import { App } from './app/app';

bootstrapApplication(App, {
	providers: [provideLocalStorage('telperion-example'), provideSseClient()],
});
