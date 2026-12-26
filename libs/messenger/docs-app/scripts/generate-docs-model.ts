/**
 * Generates `docs-model.json` for the osw/messenger docs remote from the messenger sources.
 *
 * Usage: node -r @swc-node/register libs/messenger/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/messenger',
	packageName: '@telperion/messenger',
	tagPrefix: 'messenger-v',
	basePath: BASE_PATH,
	out: 'libs/messenger/docs-app/src/generated/docs-model.json',
	rootCategory: 'core',
	categories: {
		core: { title: 'Core', description: 'The decorators and the transport-independent client and host every transport builds on.' },
		iframe: { title: 'Iframe', description: 'A parent window and the frames it embeds, over window.postMessage.' },
		worker: { title: 'Web Worker', description: 'The main thread and a dedicated worker, over the worker’s message port.' },
		broadcast: { title: 'Broadcast Channel', description: 'Tabs, windows and frames of one origin, over a BroadcastChannel.' },
		rtc: { title: 'WebRTC', description: 'Two peers, over an RTCDataChannel.' },
		chrome: { title: 'Chrome extension', description: 'Content scripts and the background of a Chrome extension, over runtime ports.' },
		electron: { title: 'Electron', description: 'A window’s page and the main process of an Electron app, over a MessagePort.' },
	},
	exclude: [
		// Internal: symbol keys, storage shapes and transport plumbing that are not entry points
		'selectors',
		'listener-storage.type',
		'broadcast/default-channel-name',
		'chrome/default-connection-name',
		'electron/channel',
		'electron/connection',
		'electron/port',
		'iframe/channel-path-splitter',
		'iframe/default-channel-name',
		'iframe/iframe.type',
		'rtc/channel-controller',
		'rtc/default-channel-name',
		'rtc/initializer',
		'rtc/rtc.type',
		'worker/initializer',
	],
});
