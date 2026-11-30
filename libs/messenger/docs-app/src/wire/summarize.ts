const MAX_LENGTH = 160;
const MAX_DEPTH = 4;

/** `Window`, `MessagePort`, class instances…: their name instead of their (possibly cross-origin) contents */
function describe(value: object): string {
	try {
		return `[${value.constructor?.name ?? 'Object'}]`;
	} catch {
		// A cross-origin window throws on any property access
		return '[Window]';
	}
}

function isPlain(value: object): boolean {
	try {
		return Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype;
	} catch {
		return false;
	}
}

/**
 * A JSON-safe copy: errors as `name: message`, other non-plain objects by name. Done before
 * `JSON.stringify`, which reads `toJSON` of every object (throwing on a cross-origin window)
 * before a replacer could step in.
 */
function printable(value: unknown, depth: number): unknown {
	if (value instanceof Error) return `${value.name}: ${value.message}`;

	if (typeof value !== 'object' || value === null) return value;

	if (!isPlain(value)) return describe(value);

	if (depth >= MAX_DEPTH) return Array.isArray(value) ? '[…]' : '{…}';

	if (Array.isArray(value)) return value.map((item) => printable(item, depth + 1));

	return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, printable(item, depth + 1)]));
}

const truncate = (text: string) => (text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text);

/**
 * Short, printable form of a request body, response value or error for the wire log. Never throws:
 * an iframe host's listeners receive the sending window, which may be cross-origin.
 */
export function summarize(value: unknown): string {
	if (value === undefined) return 'undefined';

	const copy = printable(value, 0);

	try {
		return truncate(typeof copy === 'string' && copy !== value ? copy : (JSON.stringify(copy) ?? String(copy)));
	} catch {
		return String(copy);
	}
}
