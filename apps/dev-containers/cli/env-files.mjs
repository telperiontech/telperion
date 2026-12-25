// The .env files, written from committed templates (`envTemplates`): README.md, "The .env files". Values are never printed.

import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

import { localFile } from './checkout.mjs';
import { DevError } from './errors.mjs';

const KEY_LINE = /^(\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*)(.*)$/;
/** `<...>`, and the comment after it */
const SLOT = /^<(.*)>(\s+#.*)?$/;
const PLACEHOLDER = /\$\{(DEV_[A-Z0-9_]+)\}/g;
const SHARED_NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
/** Shorter values were typed by someone, or cut */
const MIN_SECRET_LENGTH = 32;

const isSecret = (value) => (value ?? '').length >= MIN_SECRET_LENGTH;
const newSecret = () => randomBytes(32).toString('base64url');
const isSlot = (value) => SLOT.test(value ?? '');
/** What a person filled in; the text of a template that someone copied by hand is none */
const filledIn = (value) => isSlot(value) ? '' : value ?? '';

/** A value as parseEnv reads it back; it knows no escapes, only three kinds of quotes */
const written = (value) => /^[^\s#'"`]*$/.test(value) ? value : ['"', "'", '`'].filter((quote) => !value.includes(quote)).map((quote) => `${quote}${value}${quote}`)[0] ?? value;

/** The kinds of slots, by their first word; `value` gets what is after it, the current value and the shared secrets */
const SLOTS = {
	generated: { value: ({ current }) => isSecret(current) ? current : newSecret() },
	shared: { value: ({ rest, shared }) => shared.get(rest) },
	optional: { value: ({ current }) => filledIn(current) },
	required: { value: ({ current }) => filledIn(current), needed: true },
};

/** A template's lines: `{ line }`, with `key` and `before` (up to the value) of a setting, and `slot`, `rest` and `comment` of a `<...>` */
export const parseTemplate = (text) => text.split(/\r?\n/).map((line) => {
	const [, before, key, value] = KEY_LINE.exec(line) ?? [];
	const [, content, comment = ''] = SLOT.exec(value?.trim() ?? '') ?? [];
	if (content === undefined) {
		return { line, key };
	}
	const [, kind, rest] = /^(generated|shared|optional)\b[\s:]*(.*)$/.exec(content) ?? [undefined, 'required', content];
	if (kind === 'shared' && !SHARED_NAME.test(rest)) {
		throw new DevError(`${key}: <shared ...> needs a name, like <shared oidc-client-secret>`);
	}
	return { line, key, before, slot: SLOTS[kind], shared: kind === 'shared', rest, comment };
});

/**
 * One value per name of `<shared name>`: the first that a current .env has, or a new one
 * @param files {{ lines: object[], current: Record<string, string> }[]}
 */
export function sharedSecrets(files) {
	const holders = files.flatMap(({ lines, current }) => lines.filter(({ shared }) => shared).map(({ key, rest }) => ({ name: rest, value: current[key] })));
	return new Map([...new Set(holders.map(({ name }) => name))]
		.map((name) => [name, holders.filter((holder) => holder.name === name).map(({ value }) => value).find(isSecret) ?? newSecret()]));
}

/** @returns {{ text: string, unset: string[], kept: string[] }} the file; the keys to fill in; those the template does not have */
export function renderEnv({ lines, current }, { shared, placeholders }) {
	const substitute = (line) => line.replace(PLACEHOLDER, (_, name) => placeholders.get(name)
		?? (() => { throw new DevError(`\${${name}} is no address of dev-containers.json. There are: ${[...placeholders.keys()].join(', ')}`); })());
	const settings = lines.map((item) => item.slot ? { ...item, value: item.slot.value({ ...item, shared, current: current[item.key] }) } : item);
	const keys = new Set(lines.map(({ key }) => key));
	const kept = Object.keys(current).filter((key) => !keys.has(key));
	const text = settings.map(({ line, key, before, slot, value, comment }) => slot ? `${before}${written(value)}${comment}` : key ? substitute(line) : line).join('\n').trimEnd();
	const additions = kept.length ? ['', '# Not in the template, kept', ...kept.map((key) => `${key}=${written(current[key])}`)] : [];
	return { text: [text, ...additions, ''].join('\n'), unset: settings.filter(({ slot, value }) => slot?.needed && !value).map(({ key }) => key), kept };
}

/** Writes the file of every template; all are rendered first, so an error leaves the old ones */
export function writeEnvFiles(root, templates, placeholders) {
	const files = templates.map((template) => {
		const path = template.replace(/\.[^.]+$/, '');
		const file = localFile(root, path);
		try {
			return { path, lines: parseTemplate(readFileSync(join(root, template), 'utf8')), current: file ? parseEnv(readFileSync(file, 'utf8')) : {} };
		} catch (error) {
			throw error instanceof DevError ? new DevError(`${template}: ${error.message}`) : error;
		}
	});
	const shared = sharedSecrets(files);
	const rendered = files.map((file) => ({ path: file.path, ...renderEnv(file, { shared, placeholders }) }));
	rendered.forEach(({ path, text }) => writeFileSync(join(root, path), text));
	return rendered;
}
