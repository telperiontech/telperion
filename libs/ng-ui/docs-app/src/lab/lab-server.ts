import { LabApi } from '@osw/lab/frame';

/** The lab's Service Worker, the demos' API, seen from the lab page */
export class LabServer {
	/**
	 * Angular's builder does not bundle Service Workers: `build/lab-server` builds it apart and it is
	 * copied next to this page, whose folder is its scope
	 */
	static readonly api = new LabApi(() => navigator.serviceWorker.register('service-worker.js', { scope: './' }));
}
