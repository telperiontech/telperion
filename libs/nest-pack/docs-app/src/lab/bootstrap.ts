import { LabHost } from './lab-host';
import { LabServer } from './lab-server';
import './lab.css';

/** The server status in the frame's label */
class LabLabel {
	static show(state: 'ready' | 'failed', text: string): void {
		document.documentElement.dataset['server'] = state;
		(document.getElementById('status') as HTMLElement).textContent = text;
	}
}

/**
 * Runs inside the lab frame (`lab/index.html`), on the remote's own origin, embedded in a docs
 * page. It registers the Service Worker that runs the demos' Nest apps, and sends the page's requests
 * to them.
 */
new LabHost();

(document.getElementById('origin') as HTMLElement).textContent = location.origin;

LabServer.ready$.subscribe({
	next: () => LabLabel.show('ready', 'server ready'),
	error: (error: Error) => LabLabel.show('failed', `no server: ${error.message}`),
});
