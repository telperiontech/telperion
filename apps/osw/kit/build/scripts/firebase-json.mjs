/**
 * Prints the Firebase Hosting config of an osw app (used by .github/workflows/osw-deploy.yml).
 *
 * Environment:
 *   SITE          Firebase Hosting site, e.g. `osw-js-utils`
 *   PUBLIC_DIR    built app folder, e.g. `dist/osw/js-utils`
 *   CORS_ORIGIN   origin allowed to load the app's files (federated remotes); empty for the shell
 *   NO_CACHE      extra `|`-separated root files to revalidate on every load, e.g. `preview/index.html`
 *   PAGES         `true` when the app has one HTML file per page (`<page>/index.html`): the shell
 *
 * Usage: SITE=… PUBLIC_DIR=… node apps/osw/kit/build/scripts/firebase-json.mjs > firebase.json
 */
import { existsSync, readdirSync } from 'node:fs';

const { SITE, PUBLIC_DIR, CORS_ORIGIN = '', NO_CACHE = '', PAGES = '' } = process.env;

if (!SITE || !PUBLIC_DIR) {
	console.error('SITE and PUBLIC_DIR are required');
	process.exit(1);
}

/** Federation entry points must never be served stale, or the shell loads an outdated remote */
const noCacheFiles = ['mf-manifest.json', 'mf-stats.json', 'remoteEntry.js', ...NO_CACHE.split('|').filter(Boolean)];

const headers = [
	CORS_ORIGIN && {
		source: '**',
		headers: [
			{ key: 'Access-Control-Allow-Origin', value: CORS_ORIGIN },
			{ key: 'Access-Control-Allow-Methods', value: 'GET, HEAD, OPTIONS' },
			{ key: 'Access-Control-Allow-Headers', value: 'Content-Type' },
		],
	},
	{
		source: '**/*.@(js|css|woff2|woff|ttf)',
		headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
	},
	{
		source: `/@(${noCacheFiles.join('|')})`,
		headers: [{ key: 'Cache-Control', value: 'no-cache' }],
	},
].filter(Boolean);

/**
 * A path with a file is served from it; these cover the rest. A page below a library that has no file (a story,
 * a page newer than the shell's build) gets the library's HTML rather than the site's; the scripts are the same.
 */
const pageFolders = PAGES === 'true' ? readdirSync(PUBLIC_DIR).filter((name) => existsSync(`${PUBLIC_DIR}/${name}/index.html`)) : [];
const rewrites = [...pageFolders.map((name) => ({ source: `/${name}/**`, destination: `/${name}/index.html` })), { source: '**', destination: '/index.html' }];

const config = {
	hosting: {
		site: SITE,
		public: PUBLIC_DIR,
		ignore: ['firebase.json', '**/.*', '**/node_modules/**'],
		// By default `/elements` redirects to `/elements/` to serve `elements/index.html`; page URLs have no trailing slash
		...(PAGES === 'true' && { trailingSlash: false }),
		rewrites,
		headers,
	},
};

console.log(JSON.stringify(config, null, 2));
