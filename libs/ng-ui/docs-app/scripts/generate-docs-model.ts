/**
 * Generates `docs-model.json` for the osw/ng-ui docs remote from the ng-ui sources.
 *
 * Usage: node -r @swc-node/register libs/ng-ui/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { existsSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

const workspaceRoot = join(__dirname, '../../../..');
const libRoot = 'libs/ng-ui';

/** Folders that hold no entry point: sources, the docs remote, builds */
const skipped = new Set(['src', 'docs-app', 'node_modules', 'dist']);

/**
 * The published secondary entry points under `dir`, nested ones too (`form/field`): folders with an
 * `ng-package.json`. Only those with their own modules are documented; `form` only re-exports `form/field`.
 */
function entryPointsIn(dir: string): string[] {
	return readdirSync(join(workspaceRoot, libRoot, dir), { withFileTypes: true })
		.filter((dirent) => dirent.isDirectory() && !dirent.name.startsWith('.') && !skipped.has(dirent.name))
		.map((dirent) => posix.join(dir, dirent.name))
		.flatMap((entry) => [
			...(existsSync(join(workspaceRoot, libRoot, entry, 'ng-package.json')) && ownModules(entry) ? [entry] : []),
			...entryPointsIn(entry),
		]);
}

/** Whether an entry point has modules besides its barrel */
function ownModules(entry: string): boolean {
	return readdirSync(join(workspaceRoot, libRoot, entry, 'src'), { recursive: true }).some(
		(path) => String(path).endsWith('.ts') && !String(path).endsWith('index.ts') && !/\.(spec|stories)\.ts$/.test(String(path)),
	);
}

generateApiModel({
	workspaceRoot,
	libRoot,
	entryPoints: entryPointsIn(''),
	packageName: '@telperion/ng-ui',
	tagPrefix: 'ng-ui-v',
	basePath: BASE_PATH,
	out: 'libs/ng-ui/docs-app/src/generated/docs-model.json',
	// One category per entry point, in sidebar order
	categories: {
		'form/field': {
			title: 'Fields',
			description: 'Labelled form fields that read validation and errors from NgModel: text, checkbox, check groups and choices.',
		},
		pager: { title: 'Pager', description: 'Previous and next buttons for a PagedQuery, with where the list stands between them.' },
	},
});
