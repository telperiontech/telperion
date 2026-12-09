import { LabApi } from '@osw/lab/frame';

/** The lab's Service Worker, the demos' API, seen from the lab page */
export class LabServer {
	static readonly api = new LabApi(() =>
		navigator.serviceWorker.register(new URL('./server/service-worker.ts', import.meta.url), { scope: './' }),
	);
}
