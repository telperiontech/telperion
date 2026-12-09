import { LabApiServer } from '@osw/lab/server';
import { DemoRoutes } from './demo-routes';

/**
 * The lab's Service Worker: a stand-in for a real HTTP API, so the fetch demos run on a static site.
 * It answers `api/…` inside its scope (the lab folder) and lets every other request through.
 */
new LabApiServer(DemoRoutes.routes).serve();
