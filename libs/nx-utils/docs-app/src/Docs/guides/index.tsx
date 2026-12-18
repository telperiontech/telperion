import type { ReactNode } from 'react';
import { GuideArticle, type ApiGuide } from '@osw/api';
import type { NxUtilsModel } from '../../model/types';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import copy from './content/copy.md';
import fillPackageJson from './content/fill-package-json.md';
import gzipBudget from './content/gzip-budget.md';
import migratingTo2 from './content/migrating-to-2.md';
import platformRunner from './content/platform-runner.md';
import publishPlugin from './content/publish-plugin.md';
import runForEach from './content/run-for-each.md';
import runParallel from './content/run-parallel.md';
import tsBuilder from './content/ts-builder.md';
import verifyExports from './content/verify-exports.md';
import verifyFileNames from './content/verify-file-names.md';
import watch from './content/watch.md';
import { OptionsTable } from './OptionsTable';

/** Each guide's markdown */
const CONTENT: Record<GuideId, string> = {
	'migrating-to-2': migratingTo2,
	'ts-builder': tsBuilder,
	'fill-package-json': fillPackageJson,
	copy,
	'verify-exports': verifyExports,
	'verify-file-names': verifyFileNames,
	'publish-plugin': publishPlugin,
	'gzip-budget': gzipBudget,
	'run-parallel': runParallel,
	watch,
	'run-for-each': runForEach,
	'platform-runner': platformRunner,
};

/** Every executor's option table, placed by a guide's `<!-- demo: options-<executor> -->` marker */
function optionTables(model: NxUtilsModel): Record<string, ReactNode> {
	return Object.fromEntries(model.executors.map((executor) => [`options-${executor.name}`, <OptionsTable executor={executor} />]));
}

/** The guide pages for `createApiDocs`, from the catalog, their markdown and the executors' options */
export function guides(model: NxUtilsModel): readonly ApiGuide[] {
	const demos = optionTables(model);

	return GUIDE_CATALOG.map(({ id, title, summary }) => ({
		id,
		title,
		summary,
		page: () => <GuideArticle title={title} summary={summary} source={CONTENT[id]} demos={demos} />,
	}));
}

export { GUIDE_CATALOG, GUIDE_IDS } from './catalog';
