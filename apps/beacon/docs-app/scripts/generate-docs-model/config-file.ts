import type { ConfigField, ConfigType } from '../../src/model/types';
import { bracedAt, docMarkdown, structBody, typeDoc, type GoPackage } from '../../../../../apps/osw/kit/build/src/docs-model/go-source';

const SCALARS: Record<string, string> = { string: 'string', bool: 'boolean', int: 'integer', int64: 'integer' };
const FIELD = /^\s*(\w+)\s+(\S+)\s+`yaml:"([^",]+)(,omitempty)?"`(?:\s*\/\/\s*(.*))?$/;

interface GoType {
	/** Element type, without `*`, `[]` or `map[string]` */
	element: string;
	shape: 'one' | 'list' | 'map';
}

/** A field while the structs are read: `element` is the Go struct it holds, if any */
type ReadField = Omit<ConfigField, 'nested'> & { element?: string; shape: GoType['shape'] };

interface ReadType extends Omit<ConfigType, 'fields'> {
	fields: ReadField[];
}

function goType(text: string): GoType {
	const bare = text.replace(/^\*/, '');
	const list = /^\[\](\w+)$/.exec(bare);
	const map = /^map\[string\](\w+)$/.exec(bare);

	return list ? { element: list[1], shape: 'list' } : map ? { element: map[1], shape: 'map' } : { element: bare, shape: 'one' };
}

/** How a field's type is written in YAML: `list of strings`, `map of name → mapping` */
function yamlType({ element, shape }: GoType, isStruct: boolean): string {
	const item = isStruct ? 'mapping' : SCALARS[element] ?? element;

	if (shape === 'list') return `list of ${item}s`;

	return shape === 'map' ? `map of name → ${item}` : item;
}

/** Where a field's nested type sits: `targets.<name>`, `projects[]`, `github` */
function nestedPath(parent: string, key: string, shape: GoType['shape']): string {
	const path = parent ? `${parent}.${key}` : key;

	return shape === 'map' ? `${path}.<name>` : shape === 'list' ? `${path}[]` : path;
}

/** Body of `func (x *<name>) UnmarshalYAML(...)`, or `''` */
function unmarshalBody(declare: GoPackage, name: string): string {
	const start = new RegExp(`^func \\(\\w+ \\*${name}\\) UnmarshalYAML\\(`, 'm').exec(declare.source)?.index;

	return start === undefined ? '' : bracedAt(declare.source, start) ?? '';
}

/**
 * The keys of a one-key mapping read by a custom `UnmarshalYAML` (`DeployFile`):
 * `case "http-check": d.HTTPCheck = &HTTPCheckFile{}` → `http-check`, and the default
 * branch `d.Target, d.Coolify = key, &CoolifyAppFile{}` → `<target name>`.
 */
function oneKeyFields(declare: GoPackage, name: string): ReadField[] {
	const body = unmarshalBody(declare, name);
	const fallback = /\w+\.Target, \w+\.\w+ = key, &(\w+)\{\}/.exec(body)?.[1];
	const keys = [
		...(fallback ? [{ key: '<target name>', element: fallback }] : []),
		...[...body.matchAll(/case "([\w-]+)":\s*\n\s*\w+\.\w+ = &(\w+)\{\}/g)].map(([, key, element]) => ({ key, element })),
	];

	return keys.map(({ key, element }) => ({ key, type: 'mapping', required: false, description: '', element, shape: 'one' }));
}

function taggedFields(declare: GoPackage, body: string): { fields: ReadField[]; keys: Map<string, string> } {
	const keys = new Map<string, string>();
	const fields = body.split('\n').flatMap((line): ReadField[] => {
		const match = FIELD.exec(line);

		if (!match || match[3] === '-') return [];

		const [, goName, goTypeText, key, omitempty, comment = ''] = match;
		const type = goType(goTypeText);
		const isStruct = structBody(declare, type.element) !== undefined;

		keys.set(goName, key);

		return [{ key, type: yamlType(type, isStruct), required: !omitempty, description: comment, element: isStruct ? type.element : undefined, shape: type.shape }];
	});

	return { fields, keys };
}

function readStruct(declare: GoPackage, name: string, path: string): ReadType | undefined {
	const body = structBody(declare, name);

	if (body === undefined) return undefined;

	const tagged = taggedFields(declare, body);
	const fields = tagged.fields.length ? tagged.fields : oneKeyFields(declare, name);
	// Doc comments name Go fields (`TokenEnv`); the page shows YAML keys (`token_env`). A field
	// named like its key (`GitHub`, `URL`) is left alone: in prose it is the word, not the key
	const goNames = [...tagged.keys]
		.filter(([goName, key]) => goName.toLowerCase() !== key)
		.map(([goName]) => goName)
		.sort((a, b) => b.length - a.length);
	const doc = docMarkdown(typeDoc(declare, name) ?? [], { name, codeLanguage: 'yaml' });
	const description = goNames.length
		? doc.replace(new RegExp(`(?<![\\w\`])(${goNames.join('|')})(?![\\w\`])`, 'g'), (goName) => `\`${tagged.keys.get(goName)}\``)
		: doc;

	return { name, path, description, fields };
}

/**
 * The config file reference: `File` in `internal/declare` and every struct it uses, top-down
 * (a struct used in two places, like `ReleaseFile`, is shown at the first and linked from the
 * other). Fields are YAML keys with their types; descriptions are the types' doc comments and
 * the fields' trailing comments.
 */
export function configFileTypes(declare: GoPackage, problems: string[]): ConfigType[] {
	const types: ReadType[] = [];
	const shownAt = new Map<string, string>();
	const pending = [{ name: 'File', path: '' }];

	while (pending.length) {
		const { name, path } = pending.shift() as { name: string; path: string };

		if (shownAt.has(name)) continue;

		const type = readStruct(declare, name, path);

		if (!type) {
			problems.push(`internal/declare: struct ${name} not found`);

			continue;
		}

		shownAt.set(name, path);
		types.push(type);
		pending.push(
			...type.fields.flatMap((field) =>
				field.element ? [{ name: field.element, path: nestedPath(path, field.key, field.shape) }] : [],
			),
		);
	}

	return types.map((type) => ({
		...type,
		fields: type.fields.map(({ key, type, required, description, element }) => ({
			key,
			type,
			required,
			description,
			nested: element ? shownAt.get(element) : undefined,
		})),
	}));
}
