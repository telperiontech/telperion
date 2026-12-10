export interface ApiCategoryMeta {
	title: string;
	description: string;
}

/** Per-library settings of the API model generator */
export interface ApiModelConfig {
	/** Absolute path of the workspace root */
	workspaceRoot: string;
	/** Workspace-relative library folder, e.g. `libs/js-utils`; sources are read from its `src` via `tsconfig.lib.json` */
	libRoot: string;
	/**
	 * Secondary entry points (Angular package format), e.g. `['forms', 'http']`: folders of `libRoot`,
	 * each with its own `src`, imported only from `<package>/<entry>`. Each is a category, and its
	 * modules are `<entry>/<path>`. Without it, the library has one `src` and every module its own path.
	 */
	entryPoints?: readonly string[];
	/** Published package name, e.g. `@telperion/js-utils` */
	packageName: string;
	/** Release tag prefix used to resolve the version when `PACKAGE_VERSION` is unset, e.g. `js-utils-v` */
	tagPrefix: string;
	/** Mount path of the docs remote in the shell, e.g. `/js-utils` (its `BASE_PATH`); `{@link}` tags become links below it */
	basePath: string;
	/** Workspace-relative output path of `docs-model.json` (overridable with `--out`) */
	out: string;
	/** Category of root-level modules (`<package>/limit`). Defaults to `core` */
	rootCategory?: string;
	/** Display order and copy for categories; unknown folders are appended with a generated title */
	categories?: Record<string, ApiCategoryMeta>;
	/**
	 * Base entry of a `proto/`/`static/` module whose file name differs from it, e.g.
	 * `{ 'static/async-iterator': 'to-async-iteratable' }`. Others are matched by file name.
	 */
	extensionBases?: Record<string, string>;
	/**
	 * The declaration a module is documented as, when its file name does not name it, e.g.
	 * `{ 'hooks/fetch/fetch.hook': 'useFetch' }`. Others are matched by file name.
	 */
	primaries?: Record<string, string>;
	/** Module ids (no extension) of internal helpers that are not entry points, e.g. `['json-parse']` */
	exclude?: string[];
}

/**
 * A folder of modules: their ids start with `prefix`, they are imported from `<package>/<importSubpath(id)>`,
 * `barrel(sourcePath)` is the file that import resolves to, whose exports are what a module documents,
 * and `category(id)` is the category a module is listed under
 */
export interface SourceRoot {
	dir: string;
	prefix: string;
	importSubpath: (id: string) => string;
	barrel: (sourcePath: string) => string;
	category: (id: string) => string;
}

/**
 * The library's source folders: one per secondary entry point (its category, nested ones like `form/field`
 * too), else its `src` (a module's first folder is its category, the root category for top-level modules)
 */
export const sourceRoots = (config: ApiModelConfig): SourceRoot[] =>
	config.entryPoints?.map((entry) => ({
		dir: `${config.libRoot}/${entry}/src`,
		prefix: entry,
		importSubpath: () => entry,
		barrel: () => `${config.libRoot}/${entry}/src/index.ts`,
		category: () => entry,
	})) ?? [
		{
			dir: `${config.libRoot}/src`,
			prefix: '',
			importSubpath: (id) => id,
			barrel: (sourcePath) => sourcePath,
			category: (id) => folderCategory(config, id),
		},
	];
export const rootCategory = (config: ApiModelConfig) => config.rootCategory ?? 'core';

/**
 * Category of a module in the library's single `src`: its deepest folder listed in `categories`
 * (e.g. `testing/http` for `testing/http/http-session`), else its first folder, else the root category
 */
const folderCategory = (config: ApiModelConfig, id: string): string => {
	const folders = id.split('/').slice(0, -1);
	const prefixes = folders.map((_, index) => folders.slice(0, index + 1).join('/')).reverse();

	return [...prefixes.filter((prefix) => prefix in (config.categories ?? {})), ...prefixes.slice(-1), rootCategory(config)][0];
};
