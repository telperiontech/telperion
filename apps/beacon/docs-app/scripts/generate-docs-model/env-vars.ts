import type { EnvVar } from '../../src/model/types';
import { funcBody, type GoPackage } from '../../../../../apps/osw/kit/build/src/docs-model/go-source';

type CodeVar = Omit<EnvVar, 'description'>;

/** README defaults that mean "no default" */
const NO_DEFAULT = new Set(['(none)', '(empty)', '(required)', '']);
const UNITS: Record<string, string> = { Second: 's', Minute: 'm', Hour: 'h' };
const unquote = (cell: string) => cell.trim().replace(/^`|`$/g, '');

/** `15 * time.Second` → `15s`, `time.Minute` → `1m`, `4` → `4` */
function goValue(expression: string): string {
	const duration = /^(?:(\d+)\s*\*\s*)?time\.(Second|Minute|Hour)$/.exec(expression.trim());

	return duration ? `${duration[1] ?? 1}${UNITS[duration[2]]}` : expression.trim();
}

/** Fields of `observe.DefaultOptions()`: `Hot` → `15s`, `Workers` → `4` */
function pollDefaults(observe: GoPackage): Map<string, string> {
	const body = funcBody(observe, 'DefaultOptions') ?? '';

	return new Map([...body.matchAll(/(\w+):\s*([^,}\n]+)/g)].map(([, field, value]) => [field, goValue(value)]));
}

/**
 * Every `BEACON_*` variable `readSettings` reads, with its default as the code has it: the
 * fallback of go-kit's `envx.Or(getenv, "NAME", "default")`, or for the poll settings (read
 * with an empty fallback into `s.Poll.<Field>`) the field's value in `observe.DefaultOptions()`.
 * `envx.Secret(getenv, "NAME")` also reads `NAME_FILE`.
 */
function settingsVars(cmd: GoPackage, observe: GoPackage, problems: string[]): CodeVar[] {
	const body = funcBody(cmd, 'readSettings');

	if (!body) {
		problems.push('cmd/beacon: readSettings not found');

		return [];
	}

	const polls = pollDefaults(observe);
	const names = [...new Set([...body.matchAll(/"(BEACON_[A-Z_]+)"/g)].map(([, name]) => name))];

	return names.map((name) => {
		const fallback = new RegExp(`envx\\.Or\\(getenv,\\s*"${name}",\\s*"([^"]*)"\\)`).exec(body)?.[1];
		const after = body.slice(body.indexOf(`"${name}"`));
		const pollField = /^[^\n]*?s\.Poll\.(\w+)|^[\s\S]{0,200}?s\.Poll\.(\w+) = /.exec(after);
		const field = pollField?.[1] ?? pollField?.[2];

		return {
			name,
			default: fallback || (field ? polls.get(field) : undefined),
			required: new RegExp(`"${name}[^"]*must be set`).test(body),
			fileVariant: new RegExp(`envx\\.Secret\\(getenv,\\s*"${name}"\\)`).test(body),
		};
	});
}

/** `ENV NAME=value ...` lines of the Dockerfile's `runtime` stage */
function imageVars(dockerfile: string): CodeVar[] {
	const runtime = dockerfile.split(/^FROM /m).find((stage) => /^\S+ AS runtime\b/.test(stage)) ?? '';

	return [...runtime.matchAll(/^ENV (.+)$/gm)].flatMap(([, pairs]) =>
		[...pairs.matchAll(/(\w+)=(\S+)/g)].map(([, name, value]) => ({ name, default: value, required: false, fileVariant: false })),
	);
}

interface ReadmeVar {
	name: string;
	default?: string;
	fileVariant: boolean;
	description: string;
}

/**
 * One README row → its variables: `` `BEACON_POLL_HOT` / `_WARM` / `_COLD` `` with
 * `` `15s` / `2m` / `15m` `` is three variables sharing a meaning; a `` `_FILE` `` suffix is the
 * file variant of the first.
 */
function readmeVars([nameCell = '', defaultCell = '', description = '']: string[]): ReadmeVar[] {
	const [first, ...suffixes] = nameCell.split(' / ').map(unquote);
	const fileVariant = suffixes.includes('_FILE');
	const names = [first, ...suffixes.filter((suffix) => suffix !== '_FILE').map((suffix) => first.replace(/_[A-Z]+$/, suffix))];
	const defaults = defaultCell.split(' / ').map((cell) => cell.trim());

	return names.map((name, index) => {
		const cell = defaults[index] ?? '';

		return { name, default: NO_DEFAULT.has(cell) ? undefined : unquote(cell), fileVariant, description };
	});
}

/**
 * The settings reference: variables and defaults from `readSettings` and the Dockerfile,
 * meanings from the README's Settings table (`| Variable | Default | Meaning |`), in the
 * README's order. Any disagreement between the two is reported.
 */
export function envVars(cmd: GoPackage, observe: GoPackage, dockerfile: string, readmeRows: string[][], problems: string[]): EnvVar[] {
	const codeVars = new Map([...settingsVars(cmd, observe, problems), ...imageVars(dockerfile)].map((v) => [v.name, v]));
	const documented = readmeRows.flatMap(readmeVars).flatMap((readme) => {
		const code = codeVars.get(readme.name);

		if (!code) {
			problems.push(`README documents ${readme.name}, which neither readSettings nor the image's Dockerfile sets`);

			return [];
		}

		if (readme.default !== code.default) {
			problems.push(`${readme.name}: README default ${readme.default ?? '(none)'} differs from the code's ${code.default ?? '(none)'}`);
		}

		if (readme.fileVariant !== code.fileVariant) {
			problems.push(`${readme.name}: README and code disagree on a _FILE variant`);
		}

		return [{ ...code, description: readme.description }];
	});
	const names = new Set(documented.map((v) => v.name));
	const undocumented = [...codeVars.values()].filter((v) => v.name.startsWith('BEACON_') && !names.has(v.name));

	undocumented.forEach((v) => problems.push(`${v.name} is read by readSettings but missing from the README's Settings table`));

	return [...documented, ...undocumented.map((v) => ({ ...v, description: '' }))];
}
