/**
 * The live demo lab of the osw docs remotes: a page of the remote's own (`lab/index.html`, built by
 * the inferred `build/lab` target from `src/lab/main.ts[x]`) that a docs page embeds in an iframe, so
 * the demos' storage, workers and Service Workers stay on the remote's origin, out of the shell.
 *
 * - `@osw/lab`: what both ends share, the namespaced channel
 * - `@osw/lab/page`: the docs page's end (React): the frame, sized to its content, and its client
 * - `@osw/lab/frame`: the lab page's end: the host answering the page, the lab's Service Worker
 * - `@osw/lab/server`: inside that Service Worker: install, take over, answer, report to the page
 *
 * Remotes using `@osw/lab/page` must add `@source "<path>/apps/osw/kit/lab/src/page"` to their
 * Tailwind entry so the frame's classes are generated.
 */
export * from './channel';
