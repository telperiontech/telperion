/**
 * Generates `docs-model.json` for the osw/js-utils docs remote from the js-utils sources.
 *
 * Usage: node -r @swc-node/register libs/js-utils/docs-app/scripts/generate-docs-model.ts [--out <path>] [--strict]
 *   --strict  exit with an error when a module is undocumented or an extension can't be matched
 */
import { join } from 'node:path';
// Relative: plain `node -r @swc-node/register` does not apply tsconfig paths
import { generateApiModel } from '../../../../apps/osw/kit/api/generator';
import { BASE_PATH } from '../src/Docs/base-path';

generateApiModel({
	workspaceRoot: join(__dirname, '../../../..'),
	libRoot: 'libs/js-utils',
	packageName: '@telperion/js-utils',
	tagPrefix: 'js-utils-v',
	basePath: BASE_PATH,
	out: 'libs/js-utils/docs-app/src/generated/docs-model.json',
	categories: {
		core: { title: 'Core', description: 'General-purpose helpers and data structures.' },
		array: { title: 'Array', description: 'Set-like operations, async mapping, slicing and de-duplication for arrays.' },
		object: { title: 'Object', description: 'Deep cloning, freezing, mapping, comparing and diffing objects.' },
		function: { title: 'Function', description: 'Debouncing, deferring and composing functions.' },
		promise: { title: 'Promise', description: 'Timeouts, retries, concurrency limits, chaining, error tuples and other promise flow helpers.' },
		'abort-signal': { title: 'Abort Signal', description: 'Linking abort signals, for work that stops with its caller or on its own.' },
		'async-iterator': { title: 'Async Iterator', description: 'Async iterators over callback sources that end at once on an abort signal, break or return().' },
		error: { title: 'Error', description: 'Turning thrown values into readable messages.' },
		fetch: { title: 'Fetch', description: 'The JSON of a fetch answer, or an error that holds what the server said.' },
		bytes: { title: 'Bytes', description: 'Base64, base64url and hex encoding, constant-time comparison and ordering of byte arrays, and streams read up to a limit.' },
		crypto: { title: 'Crypto', description: 'Web Crypto access, random tokens and codes, PKCE challenges, HMAC-SHA256 and Ed25519 JWT chain verification for browsers, Node.js and workers.' },
		url: { title: 'URL', description: 'Trailing slashes and open-redirect-safe relative paths.' },
		graph: { title: 'Graph', description: 'Reachability and connectedness of nodes given by a neighbours function, in linear time.' },
		grid: { title: 'Grid', description: 'An immutable map of values on a 2D grid: neighbours, steps, bounds, connectedness and { "x,y": value } JSON.' },
		lattice: { title: 'Lattice', description: 'Meet and join of values ordered from wide to narrow, and chains of layers where each may only narrow the one above.' },
		predicate: { title: 'Predicate', description: 'Declarative yes/no rules over records as JSON: test, validate, fold into words or SQL.' },
		map: { title: 'Map', description: 'Helpers for Map instances, an immutable map keyed by value, and an immutable sharded map for reducers.' },
		math: { title: 'Math', description: 'Clamping numbers and rounding them to nice axis values.' },
		rank: { title: 'Rank', description: 'Fractional ranks for user-defined order, where a new rank always fits between two others.' },
		string: { title: 'String', description: 'Limiting length, escaping HTML and formatting byte sizes.' },
		time: { title: 'Time', description: 'Readable durations in milliseconds, parsing duration strings like 15m and formatting them as 3m 20s.' },
		class: { title: 'Class', description: 'Class composition helpers.' },
		color: { title: 'Color', description: 'Hex colours, OKLab mixing as CSS color-mix() does, relative luminance and WCAG contrast ratios.' },
		boolean: { title: 'Boolean', description: 'Truthiness checks.' },
		set: { title: 'Set', description: 'Helpers for Set instances.' },
	},
});
