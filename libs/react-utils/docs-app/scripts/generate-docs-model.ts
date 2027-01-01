/**
 * Generates `docs-model.json` for the osw/react-utils docs remote from the react-utils sources.
 *
 * Usage: node -r @swc-node/register libs/react-utils/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/react-utils',
	packageName: '@telperion/react-utils',
	tagPrefix: 'react-utils-v',
	basePath: BASE_PATH,
	out: 'libs/react-utils/docs-app/src/generated/docs-model.json',
	rootCategory: 'hooks',
	categories: {
		hooks: { title: 'Hooks', description: 'Observables as state, actions without double presses, notices, fetching with token refresh, and small hooks for values, timers and IDs.' },
		storage: { title: 'Storage', description: 'localStorage and sessionStorage keys as React state, on @telperion/reactive-storage.' },
		form: { title: 'Form', description: 'Form and Field components on react-hook-form, with validation rules by name.' },
	},
	// Modules whose file name does not name the declaration they are about
	primaries: {
		'hooks/fetch/fetch.hook': 'useFetch',
		'hooks/auth-fetch/AuthFetch.context': 'AuthFetchProvider',
		'storage/local-storage': 'useLocalStorage',
		'storage/session-storage': 'useSessionStorage',
	},
	// Types only, documented on the hooks that use them
	exclude: ['storage/storage.type'],
});
