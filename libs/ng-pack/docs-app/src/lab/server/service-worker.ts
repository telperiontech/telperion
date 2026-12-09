import { LabApiServer } from '@osw/lab/server';
import { BoardRoutes } from './board-routes';
import { BookRoutes } from './book-routes';
import { SessionRoutes } from './session-routes';
import { TickRoutes } from './tick-routes';

/**
 * The lab's Service Worker: a stand-in for a real HTTP API, so the fetch demos run on a static site.
 * It answers `api/…` inside its scope (the lab folder) and lets every other request through.
 */
new LabApiServer({
	...BookRoutes.routes,
	...SessionRoutes.routes,
	...TickRoutes.routes,
	...BoardRoutes.routes,
}).serve();
