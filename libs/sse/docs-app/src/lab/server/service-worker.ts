import { LabServiceWorkerScope } from '@osw/lab/server';
import { Scenario } from '../../scenarios';
import { EventStreamServer } from './event-stream-server';

/**
 * The lab's Service Worker: a stand-in for a real event stream server, so the demos run on a static
 * site. It answers `events/<scenario>` inside its scope (the lab folder) and lets every other request
 * through.
 */
LabServiceWorkerScope.serve((request, clientId) => {
	const name = Scenario.fromUrl(new URL(request.url), LabServiceWorkerScope.scope);

	return name ? EventStreamServer.respond(name, request, clientId) : undefined;
});
