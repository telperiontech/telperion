import { LabApiServer } from '@osw/lab/server';
import { MemberRoutes } from './member-routes';

/**
 * The lab's Service Worker: a stand-in for a real HTTP API, so the list demos run on a static site.
 * It answers `api/…` inside its scope (the lab folder) and lets every other request through.
 */
new LabApiServer(MemberRoutes.routes).serve();
