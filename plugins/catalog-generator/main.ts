/**
 * Generates the library catalog of the `telperion-libraries` skill from the workspace sources:
 * one reference file per `@telperion/*` package (entry points, exports and their doc summaries)
 * and per Go module, plus the package table in SKILL.md.
 *
 * Usage: node -r @swc-node/register plugins/catalog-generator/main.ts [--check]
 *   --check  write nothing; exit 1 when the committed catalog is out of date
 */
import { join } from 'node:path';
import { createCatalogProgram, libraryApi } from './exports';
import { goCatalog } from './go-packages';
import { nxExecutors } from './nx-executors';
import { readText, syncFiles, withCatalog, type GeneratedFile } from './output';
import { renderGo, renderIndex, renderLibrary } from './render';
import { goModules, readBaseConfig, readLibraries } from './workspace';

const workspaceRoot = join(__dirname, '../..');
const skillDir = 'plugins/telperion/skills/telperion-libraries';
const referencesDir = `${skillDir}/references`;
const check = process.argv.includes('--check');
const base = readBaseConfig(workspaceRoot);
const libraries = readLibraries(workspaceRoot, base.options.paths ?? {});
const program = createCatalogProgram(workspaceRoot, base.options, libraries);
const catalogs = libraries.map((library) => ({
	library,
	entries: libraryApi(program, workspaceRoot, library),
	executors: nxExecutors(workspaceRoot, library.id),
}));
const goCatalogs = goModules(workspaceRoot).map((id) => goCatalog(workspaceRoot, id));
const files: GeneratedFile[] = [
	...catalogs.map((catalog) => ({ path: `${referencesDir}/${catalog.library.id}.md`, content: renderLibrary(catalog) })),
	...goCatalogs.map((go) => ({ path: `${referencesDir}/${go.id}.md`, content: renderGo(go) })),
	{
		path: `${skillDir}/SKILL.md`,
		content: withCatalog(readText(join(workspaceRoot, skillDir, 'SKILL.md')), renderIndex(libraries, goCatalogs)),
	},
];
const changes = syncFiles(workspaceRoot, files, referencesDir, check);
const symbolCount = catalogs.reduce((sum, catalog) => sum + catalog.entries.reduce((count, entry) => count + entry.symbols.length, 0), 0);

console.log(`catalog: ${libraries.length} packages, ${goCatalogs.length} Go modules, ${symbolCount} exports`);
changes.forEach((path) => console.log(`${check ? 'out of date' : 'updated'}: ${path}`));

if (check && changes.length) {
	console.error('The skill catalog is out of date: run `nx run claude-plugin:catalog` and commit the result.');
	process.exit(1);
}
