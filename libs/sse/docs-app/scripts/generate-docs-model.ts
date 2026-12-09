/**
 * Generates `docs-model.json` for the osw/sse docs remote from the sse sources.
 *
 * Usage: node -r @swc-node/register libs/sse/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/sse',
	packageName: '@telperion/sse',
	tagPrefix: 'sse-v',
	basePath: BASE_PATH,
	out: 'libs/sse/docs-app/src/generated/docs-model.json',
	rootCategory: 'client',
	categories: {
		client: { title: 'Client', description: 'Event streams over fetch: headers, interceptors, reconnection and Last-Event-ID resume.' },
		parser: { title: 'Parser', description: 'The text/event-stream parser, as an RxJS operator over decoded text chunks.' },
		server: { title: 'Server', description: 'The write side: the text/event-stream format and streamed Response objects, for Service Workers, Deno, Bun and Node.js.' },
	},
});
