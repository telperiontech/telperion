import type { ExecutorOption } from '../src/model/types';

/** The parts of JSON Schema (draft-07) the executors' `schema.json` files use */
export interface JsonSchema {
	type?: string | string[];
	description?: string;
	default?: unknown;
	const?: unknown;
	enum?: unknown[];
	properties?: Record<string, JsonSchema>;
	required?: string[];
	items?: JsonSchema;
	additionalProperties?: boolean | JsonSchema;
	oneOf?: JsonSchema[];
	anyOf?: JsonSchema[];
	$ref?: string;
	definitions?: Record<string, JsonSchema>;
}

/** An object schema reached from an option, and the path suffix that reaches it (`[]` per array level) */
interface Member {
	suffix: string;
	schema: JsonSchema;
}

/**
 * Flattens an executor's `schema.json` into option rows: every property of every object the
 * options can be (through `$ref`, `oneOf`/`anyOf` and array items), as a dotted path.
 */
export class SchemaOptions {
	/** Paragraphs from the first one that starts with an example (`Exp:`) on are left out of a description */
	static readonly #EXAMPLE = /^\s*(exp|example)s?\b/i;

	static of(root: JsonSchema): ExecutorOption[] {
		return SchemaOptions.#rows(root, root, '');
	}

	static #rows(root: JsonSchema, node: JsonSchema, prefix: string): ExecutorOption[] {
		return SchemaOptions.#members(root, node).flatMap(({ suffix, schema }) =>
			Object.entries(schema.properties ?? {}).flatMap(([key, property]) => {
				const name = [prefix + suffix, key].filter(Boolean).join('.');
				const resolved = SchemaOptions.#resolve(root, property);
				const row: ExecutorOption = {
					name,
					type: SchemaOptions.#typeOf(root, property),
					...SchemaOptions.#defaultOf(property.default ?? resolved.default),
					required: !!schema.required?.includes(key),
					description: SchemaOptions.#description(property.description ?? resolved.description ?? ''),
				};

				return [row, ...SchemaOptions.#rows(root, property, name)];
			}),
		);
	}

	/** The object schemas an option can be, with `[]` for each array level on the way */
	static #members(root: JsonSchema, node: JsonSchema): Member[] {
		return SchemaOptions.#variants(root, node).flatMap((variant): Member[] => [
			...(variant.properties ? [{ suffix: '', schema: variant }] : []),
			...(variant.items ? SchemaOptions.#members(root, variant.items).map((member) => ({ ...member, suffix: `[]${member.suffix}` })) : []),
		]);
	}

	/** The alternatives of a schema, `$ref`s resolved and nested `oneOf`/`anyOf` flattened; a plain schema is its only one */
	static #variants(root: JsonSchema, node: JsonSchema): JsonSchema[] {
		const resolved = SchemaOptions.#resolve(root, node);
		const alternatives = resolved.oneOf ?? resolved.anyOf;

		return alternatives ? alternatives.flatMap((alternative) => SchemaOptions.#variants(root, alternative)) : [resolved];
	}

	/** `#/definitions/<name>` from the root schema, merged under the referring schema's own keywords */
	static #resolve(root: JsonSchema, node: JsonSchema): JsonSchema {
		const name = node.$ref?.replace('#/definitions/', '');
		const target = name ? root.definitions?.[name] : undefined;

		return target ? { ...SchemaOptions.#resolve(root, target), ...node, $ref: undefined } : node;
	}

	static #typeOf(root: JsonSchema, node: JsonSchema): string {
		const printed = SchemaOptions.#variants(root, node).flatMap((variant) => SchemaOptions.#print(root, variant));

		return [...new Set(printed)].join(' | ');
	}

	/** One variant's type, as TypeScript-like text */
	static #print(root: JsonSchema, variant: JsonSchema): string[] {
		if ('const' in variant) return [JSON.stringify(variant.const)];

		if (variant.enum) return variant.enum.map((value) => JSON.stringify(value));

		const types = [variant.type ?? (variant.properties ? 'object' : 'unknown')].flat();

		return types.map((type) => SchemaOptions.#printType(root, variant, type));
	}

	static #printType(root: JsonSchema, variant: JsonSchema, type: string): string {
		const record = typeof variant.additionalProperties === 'object' && !variant.properties ? variant.additionalProperties : undefined;
		const printers: Record<string, () => string> = {
			array: () => SchemaOptions.#arrayOf(variant.items ? SchemaOptions.#typeOf(root, variant.items) : 'unknown'),
			object: () => (record ? `Record<string, ${SchemaOptions.#typeOf(root, record)}>` : 'object'),
			integer: () => 'number',
		};

		return printers[type]?.() ?? type;
	}

	static #arrayOf(item: string): string {
		return item.includes(' ') ? `(${item})[]` : `${item}[]`;
	}

	static #defaultOf(value: unknown): Pick<ExecutorOption, 'default'> {
		return value === undefined ? {} : { default: JSON.stringify(value) };
	}

	/** The description's paragraphs before its examples, on one line */
	static #description(text: string): string {
		const paragraphs = text.split(/\n\s*\n/);
		const examples = paragraphs.findIndex((paragraph) => SchemaOptions.#EXAMPLE.test(paragraph));

		return paragraphs
			.slice(0, examples < 0 ? undefined : examples)
			.join(' ')
			.replace(/\s+/g, ' ')
			.trim();
	}
}
