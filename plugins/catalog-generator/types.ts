/** An importable entry of a package: `@telperion/js-utils/array` → `libs/js-utils/src/array/index.ts` */
export interface EntryPoint {
	importPath: string;
	/** Workspace-relative source file */
	file: string;
}

/** A published `@telperion/*` library of `libs/` */
export interface Library {
	/** Folder name under `libs/`, also the reference file name */
	id: string;
	name: string;
	summary: string;
	keywords: string[];
	entryPoints: EntryPoint[];
}

export interface ApiSymbol {
	name: string;
	kind: string;
	summary: string;
}

/** Public API of one entry point */
export interface EntryApi {
	importPath: string;
	symbols: ApiSymbol[];
}

/** A named item outside the TypeScript API: an Nx executor or a Go package */
export interface CatalogItem {
	name: string;
	summary: string;
}

export interface LibraryCatalog {
	library: Library;
	entries: EntryApi[];
	executors: CatalogItem[];
}

export interface GoCatalog {
	id: string;
	module: string;
	summary: string;
	packages: CatalogItem[];
}
