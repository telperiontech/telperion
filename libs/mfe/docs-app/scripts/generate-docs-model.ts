/**
 * Generates `docs-model.json` for the osw/mfe docs remote from the mfe sources.
 *
 * Usage: node -r @swc-node/register libs/mfe/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/mfe',
	packageName: '@telperion/mfe',
	tagPrefix: 'mfe-v',
	basePath: BASE_PATH,
	out: 'libs/mfe/docs-app/src/generated/docs-model.json',
	categories: {
		core: { title: 'Shell and remotes', description: 'The function a remote exposes, and the stream a shell mounts it with.' },
		testing: { title: 'Testing', description: 'A shell for the tests of a remote.' },
	},
	// The contract is a set of types; the one a remote is written against stands for it
	primaries: { contract: 'MfeBootstrap' },
});
