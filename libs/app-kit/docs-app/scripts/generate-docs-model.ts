/**
 * Generates `docs-model.json` for the osw/app-kit docs remote from the app-kit sources.
 *
 * Usage: node -r @swc-node/register libs/app-kit/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/app-kit',
	packageName: '@telperion/app-kit',
	tagPrefix: 'app-kit-v',
	basePath: BASE_PATH,
	out: 'libs/app-kit/docs-app/src/generated/docs-model.json',
	categories: {
		action: { title: 'Action', description: 'action() and its types, the error of a dropped call, and the predicates that tell results apart.' },
		draft: { title: 'Draft', description: 'draft() and its types, the group that decides whether a place may be left, and the stores that keep typed text.' },
		'draft/browser': { title: 'Draft in a browser', description: 'Asking before the tab closes, and saving when the page is hidden.' },
		notices: { title: 'Notices', description: 'createNotices() and its types, a model that is ready, the notices of an action, and a countdown.' },
		'notices/browser': { title: 'Notices in a browser', description: 'What a list element does for the pointer, the keyboard and screen readers.' },
		session: { title: 'Session', description: 'createSession() and its types, the two sources that come with it, and a value that runs out.' },
		'session/http': { title: 'Session over HTTP', description: 'fetch with a session: the access token, one renewal and one repeat, and what a failed answer says about the session.' },
	},
	// Modules whose file name does not name the declaration they are about
	primaries: {
		'action/action.types': 'Action',
		'action/action-result': 'isActionSuccess',
		'draft/draft.types': 'Draft',
		'draft/draft-group.types': 'DraftGroup',
		'draft/draft-store': 'DraftStore',
		'notices/notices.types': 'Notices',
		'notices/notices-of': 'noticesOf',
		'session/session.types': 'Session',
		'session/session-source': 'SessionSource',
	},
	// Internal, not importable from the package
	exclude: [
		'action/core/action-state',
		'action/core/call',
		'action/core/lane',
		'action/core/lanes',
		'action/core/run-call',
		'draft/core/draft-model',
		'draft/core/same',
		'notices/browser/notice-rows',
		'notices/browser/spoken-region',
		'notices/core/notice-board',
		'notices/core/notice-clock',
		'session/core/awake',
		'session/core/exclusively',
		'session/core/facet-events',
		'session/core/live-session',
		'session/core/replayed',
		'session/core/session-model',
	],
});
