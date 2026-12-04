/**
 * Generates `docs-model.json` for the osw/beacon docs remote. Beacon is written in Go, so the
 * model is read from its README (guides), its Go sources and Dockerfile (references: settings,
 * commands, config keys, automation API, MCP tools) and `examples/`. No Go toolchain is needed.
 *
 * Usage: node -r @swc-node/register apps/beacon/docs-app/scripts/generate-docs-model/main.ts [--out <path>] [--strict]
 *   --strict  exit with an error when the README and the code disagree, or a link does not resolve
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { argValue, writeJson } from '../../../../../apps/osw/kit/build/src/model-cli';
import { resolveVersion } from '../../../../../apps/osw/kit/build/src/resolve-version';
import { examples } from '../../../../../apps/osw/kit/build/src/docs-model/examples';
import { readPackage } from '../../../../../apps/osw/kit/build/src/docs-model/go-source';
import { ImageBundle } from '../../../../../apps/osw/kit/build/src/docs-model/images';
import { firstTable, parseReadme, rewriteMarkdown, tableRows, type LinkContext } from '../../../../../apps/osw/kit/build/src/docs-model/readme';
import { REPO_URL } from '../../../../../apps/osw/kit/docs/src/meta/links';
import type { DocsModel } from '../../src/model/types';
import { apiGroups } from './api-routes';
import { cliReference } from './cli';
import { mcpTools } from './mcp-tools';
import { configFileTypes } from './config-file';
import { envVars } from './env-vars';
import { anchorRoutes, buildPages, exampleRoute, splitSubsections } from './pages';

const WORKSPACE_ROOT = join(__dirname, '../../../../..');
const APP = 'apps/beacon';
const APP_ROOT = join(WORKSPACE_ROOT, APP);
const OUT = argValue('--out') ?? join(APP_ROOT, 'docs-app/src/generated/docs-model.json');
const strict = process.argv.includes('--strict');
const problems: string[] = [];
const images = new ImageBundle(APP_ROOT);
const readme = splitSubsections(parseReadme(readFileSync(join(APP_ROOT, 'README.md'), 'utf8')));
const section = (slug: string) => readme.sections.find((candidate) => candidate.slug === slug)?.body ?? '';
const links: LinkContext = {
	libRoot: APP,
	workspaceRoot: WORKSPACE_ROOT,
	anchors: anchorRoutes(readme.sections),
	exampleRoute,
	repoUrl: REPO_URL,
	image: images.add,
	problems,
};
const { pages, nav } = buildPages(readme, links);
const cmd = readPackage(APP_ROOT, 'cmd/beacon');
const access = readPackage(APP_ROOT, 'internal/access');
const model: DocsModel = {
	name: 'Beacon',
	image: 'telperiontech/beacon',
	version: resolveVersion('beacon-v', WORKSPACE_ROOT),
	intro: rewriteMarkdown(readme.intro, links),
	pages,
	nav,
	env: envVars(cmd, readPackage(APP_ROOT, 'internal/observe'), readFileSync(join(APP_ROOT, 'Dockerfile'), 'utf8'), firstTable(section('settings')), problems).map(
		(envVar) => ({ ...envVar, description: rewriteMarkdown(envVar.description, links) }),
	),
	cli: cliReference(cmd, problems),
	configFile: configFileTypes(readPackage(APP_ROOT, 'internal/declare'), problems),
	api: apiGroups(readPackage(APP_ROOT, 'internal/api'), access, problems),
	// The README's MCP table names the tools in its first column: `overview`, `package`, …
	mcp: mcpTools(
		readPackage(APP_ROOT, 'internal/mcp'),
		access,
		firstTable(section('mcp-server')).flatMap(([tools = '']) => [...tools.matchAll(/`(\w+)`/g)].map(([, name]) => name)),
		problems,
	),
	// The Quick start's examples table follows its ports table
	examples: examples(join(APP_ROOT, 'examples'), tableRows(section('quick-start')), problems),
};

writeJson(OUT, model);
// Next to the model: the README images, bundled with the remote
images.write(join(dirname(OUT), 'images.ts'));

console.log(
	`docs-model: ${pages.length} pages, ${model.env.length} variables, ${model.cli.commands.length} commands, ` +
		`${model.configFile.length} config types, ${model.api.reduce((count, group) => count + group.routes.length, 0)} API routes, ` +
		`${model.mcp.length} MCP tools, ${model.examples.length} examples (v${model.version}) → ${OUT}`,
);
problems.forEach((problem) => console.warn(`docs-model: ${problem}`));

if (strict && problems.length) {
	console.error(`docs-model: ${problems.length} problem(s); fix them or run without --strict`);
	process.exit(1);
}
