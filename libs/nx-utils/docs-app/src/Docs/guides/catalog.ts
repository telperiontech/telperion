/**
 * The guides, in sidebar order, and the executors whose option tables each one shows (at its
 * `<!-- demo: options-<executor> -->` markers). React-free: the sitemap and the model generator read it.
 */
export const GUIDE_CATALOG = [
	{ id: 'migrating-to-2', title: 'Migrating to 2.0', summary: 'From @thalesrc/nx-utils and the 1.x executors: the Rollup ts-builder and the new fill-package-json take the old names.', executors: [] },
	{ id: 'ts-builder', title: 'ts-builder', summary: 'Builds a TypeScript library with Rollup: per-file and flat ESM, CommonJS, IIFE and UMD bundles, .d.ts and .d.cts types, tree-shaken.', executors: ['ts-builder'] },
	{ id: 'fill-package-json', title: 'fill-package-json', summary: 'Writes the published package.json: an exports map in spec order from the build manifest, sideEffects, top-level fields and CDN fields.', executors: ['fill-package-json'] },
	{ id: 'copy', title: 'copy', summary: 'Copies files by glob, replaces strings in them (also from environment variables) and resizes images.', executors: ['copy'] },
	{ id: 'verify-exports', title: 'verify-exports', summary: 'Fails a release that imports a subpath of a workspace package that package does not export, or an ESM subpath Node may not resolve.', executors: ['verify-exports'] },
	{ id: 'verify-file-names', title: 'verify-file-names', summary: 'Fails a package with two files or folders that differ only in case, which Windows and macOS cannot hold.', executors: ['verify-file-names'] },
	{ id: 'publish-plugin', title: 'Publish plugin', summary: 'An Nx plugin that infers the publish chain of every library tagged publish:npm: build, copy, fill package.json, verify and npm publish.', executors: [] },
	{ id: 'gzip-budget', title: 'gzip-budget', summary: 'Fails when the gzipped initial bundle of a built web app, everything index.html loads, is over budget.', executors: ['gzip-budget'] },
	{ id: 'run-parallel', title: 'run-parallel', summary: 'Starts commands one after another, each once the previous one prints its ready text, and keeps them running together.', executors: ['run-parallel'] },
	{ id: 'watch', title: 'watch', summary: 'Runs a command for every changed file of a glob, with the file\'s path, name and extension in it.', executors: ['watch'] },
	{ id: 'run-for-each', title: 'run-for-each', summary: 'Runs a command once per item of a list or per file of a glob, in parallel or one by one.', executors: ['run-for-each'] },
	{ id: 'platform-runner', title: 'platform-runner', summary: 'Runs a script with values that differ per operating system, e.g. a binary\'s name on Windows and Linux.', executors: ['platform-runner'] },
] as const satisfies readonly { id: string; title: string; summary: string; executors: readonly string[] }[];

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];

export const GUIDE_IDS: readonly GuideId[] = GUIDE_CATALOG.map((guide) => guide.id);

/** Every executor a guide documents, in guide order */
export const DOCUMENTED_EXECUTORS: readonly string[] = GUIDE_CATALOG.flatMap((guide) => guide.executors);
