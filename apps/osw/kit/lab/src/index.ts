/**
 * The live demo lab of the osw docs remotes: a page of the remote's own (`lab/index.html`, built by
 * the inferred `build/lab` target from `src/lab/main.ts[x]`) that a docs page embeds in an iframe, so
 * the demos' storage, workers and Service Workers stay on the remote's origin, out of the shell.
 *
 * - `@osw/lab`: what every end shares, the namespaced channel and the demo API's records
 * - `@osw/lab/page`: the docs page's end (React): the frame, sized to its content, and its client
 * - `@osw/lab/frame`: the lab page's end: the host answering the page, the lab's Service Worker and
 *   its demo API (`LabApi`: up or not, and the requests it answered)
 * - `@osw/lab/server`: inside that Service Worker: install, take over, answer, report to the page;
 *   `LabApiServer` serves a demo HTTP API from `ApiRoutes`, `LabFetchServer` real server apps on a
 *   fetch runtime (e.g. Nest through `@telperion/nest-pack/fetch`), one folder each
 *
 * Request demos ready-made: the page renders `FetchDemo` (a list of requests and their answers),
 * the lab page starts a `FetchDemoHost` (sends them) and the Service Worker a `LabFetchServer`
 * (answers them); `FetchDemoRequest` and its kin are what the ends share.
 *
 * A remote tagged `lab:angular` builds its lab page with Angular's builder instead (`src/lab/main.ts`
 * bootstraps an Angular app). That builder bundles no Service Worker, so `build/lab-server` builds
 * `src/lab/server/service-worker.ts` apart and copies it next to the page, as `service-worker.js`.
 *
 * Remotes using `@osw/lab/page` must add `@source "<path>/apps/osw/kit/lab/src/page"` to their
 * Tailwind entry so the frame's classes are generated.
 */
export * from './api';
export * from './channel';
export * from './fetch-demo';
