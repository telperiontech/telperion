import { Scenario } from '../../scenarios';
import { EventStreamServer } from './event-stream-server';

declare const self: ServiceWorkerGlobalScope;

/**
 * The lab's Service Worker: a stand-in for a real event stream server, so the demos run on a static
 * site. It answers `events/<scenario>` inside its scope (the lab folder) and lets every other request
 * through. Registered by the lab page; takes over right away so the first demo needs no reload.
 */
self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
	const name = Scenario.fromUrl(new URL(event.request.url), self.registration.scope);

	if (name) event.respondWith(EventStreamServer.respond(name, event.request, event.clientId));
});
