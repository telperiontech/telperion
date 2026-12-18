/**
 * Generates `docs-model.json` for the osw/nx-utils docs remote from `libs/nx-utils/executors.json`
 * and the executors' `schema.json` files.
 *
 * Usage: node -r @swc-node/register libs/nx-utils/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a guide documents an executor that executors.json does not declare
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { argValue, writeJson } from '../../../../apps/osw/kit/build/src/model-cli';
import { resolveVersion } from '../../../../apps/osw/kit/build/src/resolve-version';
import { DOCUMENTED_EXECUTORS } from '../src/Docs/guides/catalog';
import type { ExecutorDoc, NxUtilsModel } from '../src/model/types';
import { SchemaOptions, type JsonSchema } from './schema-options';

interface ExecutorsJson {
	executors: Record<string, { schema: string; description?: string }>;
}

const workspaceRoot = join(__dirname, '../../../..');
const libRoot = join(workspaceRoot, 'libs/nx-utils');
const out = join(workspaceRoot, argValue('--out') ?? 'libs/nx-utils/docs-app/src/generated/docs-model.json');
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));
const declared = readJson<ExecutorsJson>(join(libRoot, 'executors.json')).executors;
const executors: ExecutorDoc[] = Object.entries(declared).map(([name, { schema, description = '' }]) => ({
	name,
	description,
	options: SchemaOptions.of(readJson<JsonSchema>(join(libRoot, schema))),
}));
const names = new Set(executors.map((executor) => executor.name));
const missing = DOCUMENTED_EXECUTORS.filter((name) => !names.has(name));
const undocumented = executors.map((executor) => executor.name).filter((name) => !DOCUMENTED_EXECUTORS.includes(name));
const model: NxUtilsModel = {
	packageName: '@telperion/nx-utils',
	version: resolveVersion('nx-utils-v', workspaceRoot),
	generatedAt: new Date().toISOString(),
	categories: [],
	entries: [],
	executors,
};

writeJson(out, model);
undocumented.forEach((name) => console.warn(`docs-model: executor "${name}" has no guide (src/Docs/guides/catalog.ts)`));
missing.forEach((name) => console.error(`docs-model: a guide documents "${name}", which executors.json does not declare`));
console.log(`docs-model: ${executors.length} executors, v${model.version} → ${dirname(out)}`);

process.exitCode = process.argv.includes('--strict') && missing.length ? 1 : 0;
