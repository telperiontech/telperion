/**
 * Generates `docs-model.json` for the osw/ng-pack docs remote from the ng-pack sources.
 *
 * Usage: node -r @swc-node/register libs/ng-pack/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

const workspaceRoot = join(__dirname, '../../../..');
const libRoot = 'libs/ng-pack';
/** The published secondary entry points: folders with an `ng-package.json` (a disabled one, like `tsf`, is renamed) */
const entryPoints = readdirSync(join(workspaceRoot, libRoot), { withFileTypes: true })
	.filter((dirent) => dirent.isDirectory() && existsSync(join(workspaceRoot, libRoot, dirent.name, 'ng-package.json')))
	.map((dirent) => dirent.name);

generateApiModel({
	workspaceRoot,
	libRoot,
	entryPoints,
	packageName: '@telperion/ng-pack',
	tagPrefix: 'ng-pack-v',
	basePath: BASE_PATH,
	out: 'libs/ng-pack/docs-app/src/generated/docs-model.json',
	// One category per entry point, in sidebar order
	categories: {
		'fetcher-signal': { title: 'Fetcher signal', description: 'GET requests as signals: path and query parameters from signals, observables or promises, with loading and error state.' },
		pagination: { title: 'Pagination', description: 'Paged lists: a debounced search and a page that starts over with it, as query parameters for a nest-pack list endpoint.' },
		'action-signal': { title: 'Action signal', description: 'Mutations as signals: pending, error and result state, no double submits, and reloading the data they changed.' },
		http: { title: 'HTTP', description: 'An HttpClient interceptor: short @@service/path URLs, the bearer token, and one shared token refresh.' },
		'sse-client': { title: 'SSE client', description: 'Server-Sent Events over fetch as Observables, with headers, reconnection and HttpClient-like interceptors.' },
		'storage-signals': { title: 'Storage signals', description: 'localStorage, sessionStorage and cookie keys as writable signals that every component sees change.' },
		forms: { title: 'Forms', description: 'Directives that keep template-driven form logic in the template: valid submits, value changes, resets and checkbox lists.' },
		common: { title: 'Common', description: 'Pipes and directives for templates: keys, values and entries of maps and objects, repeat counts, unless and element size.' },
		utils: { title: 'Utils', description: 'Signals and Observables back and forth, host events, event modifiers, service directives and HTTP error messages.' },
		'runtime-config': { title: 'Runtime config', description: 'The deployed config of an app (e.g. /environment.json) as signals and an Observable, with an optional start gate.' },
		router: { title: 'Router', description: 'Path and query parameters of the current route as signals that follow it, view transition types by route, and a router history kept in memory.' },
		'view-transition': { title: 'View transition', description: 'Signal writes that run as view transitions once Angular has rendered the new value.' },
		seo: { title: 'SEO', description: 'Title, meta, Open Graph, Twitter card and canonical tags that follow the active route, on the server too.' },
		session: { title: 'Session', description: 'A session of @telperion/app-kit/session as a signal, route guards that wait until it is known, and an interceptor that renews it.' },
		analytics: { title: 'Analytics', description: 'Analytics that loads after consent, sends every navigation as its route pattern and checks events at compile time.' },
		mfe: { title: 'Micro frontends', description: 'An Angular app as a remote, and an outlet that mounts remotes of any framework in an Angular template.' },
		dialog: { title: 'Dialog', description: 'What a dialog is about as a signal: it closes after a success, stays open after a failure and works with any dialog element.' },
		draft: { title: 'Draft', description: 'Forms that know what is typed and not saved, a guard and a question before it gets lost, and a store that brings it back.' },
		notices: { title: 'Notices', description: 'Short messages that go by themselves as a signal, what actions have to say, and a directive for the element that draws them.' },
		media: { title: 'Media', description: 'Media devices and camera or microphone tracks as signals that stop with their injection context.' },
		'iframe-auto-size': { title: 'Iframe auto size', description: 'Directives that size an iframe to the page inside it, on both ends of the frame.' },
	},
	// Modules whose file name does not name the declaration they are about
	primaries: {
		'action-signal/action-reducers': 'onRun',
		'seo/seo.types': 'PageSeo',
		'sse-client/features/feature': 'SseFeature',
		'storage-signals/local-storage': 'localStorageSignal',
		'storage-signals/session-storage': 'sessionStorageSignal',
		'storage-signals/cookie-storage': 'cookieStorageSignal',
	},
});
