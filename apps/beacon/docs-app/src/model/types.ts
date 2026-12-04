/**
 * Shape of `generated/docs-model.json`, written by `scripts/generate-docs-model` from the
 * README, the Go sources, the Dockerfile and `examples/`. React-free: the generator imports it.
 */

/** How a page's body is rendered: README prose, or a reference generated from Go */
export type PageKind = 'guide' | 'env' | 'cli' | 'config-file' | 'api' | 'mcp' | 'examples';

export interface Page {
	/** URL segment below the base path */
	slug: string;
	title: string;
	kind: PageKind;
	/** First sentence of the page, for cards and the meta description */
	summary: string;
	/** Prose shown above (or as) the page body; links already point at docs routes */
	markdown: string;
	/** `###` headings of `markdown`, for the in-page outline */
	headings: { id: string; text: string }[];
}

export interface NavGroup {
	title: string;
	slugs: string[];
}

/** One `BEACON_*` variable read by `readSettings`, or one the image sets (`GOMEMLIMIT`) */
export interface EnvVar {
	name: string;
	/** Default from the Go source or the Dockerfile; `undefined` when there is none */
	default?: string;
	required: boolean;
	/** `NAME_FILE` reads the value from a file (Docker secrets) */
	fileVariant: boolean;
	/** From the README's Settings table */
	description: string;
}

export interface CliFlag {
	name: string;
	type: 'string' | 'bool' | 'int';
	default: string;
	description: string;
}

/** `server`: next to the database (`docker exec`); `client`: a running Beacon over `/api/v1` */
export type CliGroup = 'server' | 'client';

export interface CliCommand {
	/** `''` for the server itself (no command) */
	name: string;
	group: CliGroup;
	/** e.g. `apply [-f FILE] [--dry-run]` */
	synopsis: string;
	/** One line from the usage text */
	summary: string;
	/** Doc comment of the command's Go function */
	details: string;
	/** What the command takes, e.g. `run`'s `release PACKAGE [--bump ...]` */
	forms: string[];
	flags: CliFlag[];
}

export interface Cli {
	commands: CliCommand[];
	/** Notes of the usage text below the client commands (`--json`, exit codes) */
	clientNotes: string;
}

export interface ConfigField {
	key: string;
	/** YAML-ish type, e.g. `list of strings`, `map of name → mapping` */
	type: string;
	required: boolean;
	/** Trailing Go comment, when the field has one */
	description: string;
	/** `path` of the config type the field holds, when it holds one */
	nested?: string;
}

/** One struct of the config file (`internal/declare`) */
export interface ConfigType {
	/** Go struct name, e.g. `PackageFile` */
	name: string;
	/** Where it sits in the file: `''` for the top level, `targets.<name>`, `projects[]` */
	path: string;
	description: string;
	fields: ConfigField[];
}

/** One route of the automation API (`AutomationRoutes` in `internal/api`) */
export interface ApiRoute {
	method: 'GET' | 'POST' | 'PUT' | 'DELETE';
	/** Below `/api/v1/`, e.g. `runs/{id}/cancel` */
	path: string;
	/** The token scope it needs; `''` for any token */
	scope: string;
	/** What a call takes from the token's rate limit (1, a start 10) */
	cost: number;
	/** Handler doc comment, without the handler name */
	description: string;
	/** Query parameters the handler reads */
	query: string[];
	/** Request headers the handler reads */
	headers: string[];
}

export interface ApiGroup {
	/** First path segment, e.g. `runs` */
	resource: string;
	routes: ApiRoute[];
}

export interface McpInput {
	name: string;
	/** JSON type, e.g. `string`, `integer`, `list of strings`, `object` */
	type: string;
	required: boolean;
	/** The field's `jsonschema` description */
	description: string;
}

/** One tool of the MCP server (`internal/mcp`) */
export interface McpTool {
	name: string;
	description: string;
	/** Scopes a token needs to see the tool */
	scopes: string[];
	/** Changes nothing (`readOnlyHint`) */
	readOnly: boolean;
	/** Can undo or stop work (`destructiveHint`) */
	destructive: boolean;
	inputs: McpInput[];
}

export interface Example {
	/** Path below `examples/` */
	path: string;
	language: string;
	code: string;
	/** From the README's Quick start table */
	description: string;
}

export interface DocsModel {
	name: string;
	/** GHCR image, `owner/name` */
	image: string;
	version: string;
	/** README text above the first section, as markdown */
	intro: string;
	pages: Page[];
	nav: NavGroup[];
	env: EnvVar[];
	cli: Cli;
	configFile: ConfigType[];
	api: ApiGroup[];
	mcp: McpTool[];
	examples: Example[];
}
