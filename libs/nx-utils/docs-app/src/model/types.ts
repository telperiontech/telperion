/**
 * Shape of `docs-model.json` of the nx-utils docs remote, written by `scripts/generate-docs-model.ts`
 * from `executors.json` and the executors' `schema.json` files. Shared by the generator and the UI.
 */
import type { DocsModel } from '@osw/api';

/** One option of an executor; nested options are flattened into dotted paths (`formats.esm.perFile`, `commands[].cwd`) */
export interface ExecutorOption {
	/** Dotted path of the option in `options`; `[]` marks the items of an array */
	name: string;
	/** Printed type, e.g. `string | string[]`, `"auto" | Record<string, string>` */
	type: string;
	/** JSON of the schema's default, when it has one */
	default?: string;
	required: boolean;
	/** The schema's description, without its examples */
	description: string;
}

export interface ExecutorDoc {
	/** Executor name after `@telperion/nx-utils:` */
	name: string;
	/** Description from `executors.json` */
	description: string;
	options: ExecutorOption[];
}

/** An empty API model (nx-utils has no importable modules) plus the executors */
export interface NxUtilsModel extends DocsModel {
	executors: ExecutorDoc[];
}
