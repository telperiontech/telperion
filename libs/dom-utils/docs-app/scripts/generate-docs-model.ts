/**
 * Generates `docs-model.json` for the osw/dom-utils docs remote from the dom-utils sources.
 *
 * Usage: node -r @swc-node/register libs/dom-utils/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/dom-utils',
	packageName: '@telperion/dom-utils',
	tagPrefix: 'dom-utils-v',
	basePath: BASE_PATH,
	out: 'libs/dom-utils/docs-app/src/generated/docs-model.json',
	categories: {
		element: { title: 'Element', description: 'Ancestors, live clones, sizes and anchored positions of elements.' },
		cookie: { title: 'Cookie', description: 'Expiring cookies on the host and every parent domain.' },
		event: { title: 'Event', description: 'Events of a target as an async iterator, whether the page is hidden, and custom events that work like native ones: scrolling, size changes, pointer drags and close requests along logical axes.' },
		file: { title: 'File', description: 'Saving a Blob the page received as a file download.' },
		'indexed-db': { title: 'IndexedDB', description: 'IndexedDB with promises, batched iterations, migrations and the changes of every tab.' },
		lock: { title: 'Lock', description: 'Web Locks of the origin, held while subscribed, and a fake of them for tests.' },
		network: { title: 'Network', description: 'What the browser knows about the connection, over navigator.connection.' },
		storage: { title: 'Storage', description: 'Storage quota, usage and persistence of the origin, over navigator.storage.' },
		media: { title: 'Media', description: 'Media devices, camera and microphone tracks, and the audio level of a track.' },
		script: { title: 'Script', description: 'Loading a script on demand, once per address.' },
		style: { title: 'Style', description: 'Constructed stylesheets adopted into the document.' },
		iframe: { title: 'Iframe', description: 'Sizing an iframe to the content of the framed page.' },
	},
	// Internal helpers, not exported from their entry points
	exclude: [
		'event/event-listener-hook',
		'event/per-target',
		'event/scroll-source',
		'media/audio/shared-audio-context',
		'indexed-db/change-channel',
		'indexed-db/cursor',
		'indexed-db/idb-events',
		'indexed-db/open',
		'indexed-db/store-scope',
	],
});
