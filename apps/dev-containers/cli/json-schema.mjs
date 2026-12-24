// The part of JSON Schema that schema/dev-containers.schema.json uses, so the schema an editor checks the file with is
// also the one the CLI checks it with. An unknown keyword is an error rather than a check that silently does not happen.

const ANNOTATIONS = new Set(['$schema', '$id', 'title', 'description', 'definitions']);

const typeOf = (value) => Array.isArray(value) ? 'array' : value === null ? 'null' : Number.isInteger(value) ? 'integer' : typeof value;
const isObject = (value) => typeOf(value) === 'object';
const under = (path, key) => typeof key === 'number' ? `${path}[${key}]` : [path, key].filter(Boolean).join('.');

/**
 * Each keyword: what the schema says, the value and its context → the problems. A string is a problem of the value
 * itself; those of what is inside it come from `check`, with their own path.
 */
const KEYWORDS = {
	$ref: (ref, value, { check, path, root }) => check(ref.replace('#/', '').split('/').reduce((node, key) => node[key], root), value, path),
	type: (types, value) => [types].flat().includes(typeOf(value)) ? [] : [`must be ${[types].flat().join(' or ')}`],
	enum: (values, value) => values.includes(value) ? [] : [`must be one of: ${values.join(', ')}`],
	pattern: (pattern, value) => typeof value !== 'string' || new RegExp(pattern).test(value) ? [] : [`does not match ${pattern}`],
	minimum: (minimum, value) => typeof value !== 'number' || value >= minimum ? [] : [`must be at least ${minimum}`],
	maximum: (maximum, value) => typeof value !== 'number' || value <= maximum ? [] : [`must be at most ${maximum}`],
	minItems: (count, value) => !Array.isArray(value) || value.length >= count ? [] : [`needs at least ${count} item(s)`],
	items: (items, value, { check, path }) => Array.isArray(value) ? value.flatMap((item, index) => check(items, item, under(path, index))) : [],
	required: (keys, value) => isObject(value) ? keys.filter((key) => !Object.hasOwn(value, key)).map((key) => `needs "${key}"`) : [],
	properties: (properties, value, { check, path }) => isObject(value)
		? Object.keys(properties).filter((key) => Object.hasOwn(value, key)).flatMap((key) => check(properties[key], value[key], under(path, key)))
		: [],
	propertyNames: (names, value, { check, path }) => isObject(value) ? Object.keys(value).flatMap((key) => check(names, key, under(path, key))) : [],
	additionalProperties: (rest, value, { check, path, schema }) => isObject(value)
		? Object.keys(value).filter((key) => !Object.hasOwn(schema.properties ?? {}, key))
			.flatMap((key) => rest === false ? [`has an unknown key "${key}"`] : check(rest, value[key], under(path, key)))
		: [],
};

/** @returns {string[]} what is wrong with `value`, as "<path>: <problem>" lines; empty when nothing is */
export function problemsOf(root, value) {
	const check = (schema, node, path) => Object.entries(schema).filter(([keyword]) => !ANNOTATIONS.has(keyword)).flatMap(([keyword, expected]) => {
		if (!Object.hasOwn(KEYWORDS, keyword)) {
			throw new Error(`The schema uses "${keyword}", which cli/json-schema.mjs does not know`);
		}
		return KEYWORDS[keyword](expected, node, { check, path, schema, root })
			.map((problem) => typeof problem === 'string' ? { path, problem } : problem);
	});
	return check(root, value, '').map(({ path, problem }) => `${path || 'the file'}: ${problem}`);
}
