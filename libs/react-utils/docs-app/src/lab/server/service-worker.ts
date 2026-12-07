import { LabServiceWorkerScope } from '@osw/lab/server';
import { ApiServer } from './api-server';

/**
 * The lab's Service Worker: a stand-in for a real HTTP API, so the fetch demos run on a static site.
 * It answers `api/…` inside its scope (the lab folder) and lets every other request through.
 */
LabServiceWorkerScope.serve((request, clientId) =>
	ApiServer.handles(new URL(request.url), LabServiceWorkerScope.scope) ? ApiServer.respond(request, LabServiceWorkerScope.scope, clientId) : undefined,
);
