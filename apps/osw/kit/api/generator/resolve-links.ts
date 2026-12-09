import { memberAnchor } from '../src/model/anchors';
import type { DocsDeclaration, DocsEntry } from '../src/model/types';

/** `{@link Target}`, `{@link Target | text}` or `{@link Target text}`, also as `@linkcode` and `@linkplain` */
const LINK_TAG = /\{@link(?:code|plain)?\s+([^\s|}]+)\s*\|?\s*([^}]*)\}/g;
/** Fields of the model that hold doc comment text, rendered as inline markdown */
const TEXT_KEYS = new Set(['summary', 'description', 'text', 'returns', 'see']);

/** A declaration a link can point at: its entry, and the anchor of a declaration that is not the entry's primary */
interface LinkTarget {
	entry: DocsEntry;
	declaration: DocsDeclaration;
	anchor?: string;
}

/** Every documented declaration by name; an entry's primary wins over a module that only re-exports or mentions it */
function linkTargets(entries: DocsEntry[]): Map<string, LinkTarget> {
	return new Map([
		...entries.flatMap((entry) => entry.related.map((declaration) => [declaration.name, { entry, declaration, anchor: declaration.name }] as const)),
		...entries.map((entry) => [entry.primary.name, { entry, declaration: entry.primary }] as const),
	]);
}

/** The documented member of a declaration with this name */
const memberOf = (declaration: DocsDeclaration | undefined, name: string | undefined) => declaration?.members?.find((member) => member.name === name);

/**
 * Markdown for one link tag in the doc comment of `scope`: a link to a member of `scope` on the same page
 * (`{@link connect}`), to a URL, or to a declaration's page and its member's or related declaration's anchor
 * there; inline code for names the library does not document (`AbortSignal`, `JwtService`)
 */
function linkMarkdown(target: string, text: string, scope: DocsDeclaration, targets: Map<string, LinkTarget>, basePath: string): string {
	const [name, member] = target.split(/[.#]/);
	const found = targets.get(name);
	const local = memberOf(scope, name);
	const memberMatch = memberOf(found?.declaration, member);
	const anchor = (memberMatch && memberAnchor(memberMatch)) ?? found?.anchor;
	const href = [
		local && `#${memberAnchor(local)}`,
		target.match(/^https?:\/\/\S+$/)?.[0],
		found && `${basePath}/${found.entry.id}${anchor ? `#${anchor}` : ''}`,
	].find(Boolean);
	const label = text.trim() || target.replace('#', '.');

	return href ? `[${label}](${href})` : `\`${label}\``;
}

/** Applies `map` to every doc text field of a model value (`summary`, `description`, tag texts, `returns`, `see`) */
function mapDocText<T>(value: T, map: (text: string) => string, key?: string): T {
	if (typeof value === 'string') return (key && TEXT_KEYS.has(key) ? map(value) : value) as T;

	if (Array.isArray(value)) return value.map((item) => mapDocText(item, map, key)) as T;

	if (value && typeof value === 'object') {
		return Object.fromEntries(Object.entries(value).map(([field, child]) => [field, mapDocText(child, map, field)])) as T;
	}

	return value;
}

/**
 * Turns the `{@link}` tags of every doc text into markdown links to the docs pages (`<basePath>/<entry id>#<anchor>`),
 * which `Inline` and `Markdown` of `@osw/docs` render; plain-text views read them through `plainText`. A tag resolves
 * in the declaration whose comment holds it: extensions and globals in the entry's primary.
 */
export function resolveLinks(entries: DocsEntry[], basePath: string): DocsEntry[] {
	const targets = linkTargets(entries);
	const resolveIn =
		(scope: DocsDeclaration) =>
		<T>(value: T): T =>
			mapDocText(value, (text) => text.replace(LINK_TAG, (_tag, target: string, label: string) => linkMarkdown(target, label, scope, targets, basePath)));

	return entries.map((entry) => ({
		...entry,
		primary: resolveIn(entry.primary)(entry.primary),
		related: entry.related.map((declaration) => resolveIn(declaration)(declaration)),
		extensions: resolveIn(entry.primary)(entry.extensions),
		globals: resolveIn(entry.primary)(entry.globals),
	}));
}
