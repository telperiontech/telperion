/**
 * Readers for docs-model generators of apps documented from their README, Go sources and
 * `examples/` (frp-gate, Beacon). Generators import the files directly (plain
 * `node -r @swc-node/register` does not apply tsconfig paths); this index is for everything else.
 */
export { examples, type Example } from './examples';
export {
	bracedAt,
	docMarkdown,
	funcBody,
	funcDoc,
	readPackage,
	stringLiterals,
	structBody,
	typeDoc,
	type GoPackage,
} from './go-source';
export {
	firstTable,
	parseReadme,
	rewriteMarkdown,
	summaryOf,
	tableRows,
	withoutFirstTable,
	type LinkContext,
	type Readme,
	type Section,
} from './readme';
export { ImageBundle } from './images';
