import type { Cli, CliCommand, CliFlag, CliGroup } from '../../src/model/types';
import { docMarkdown, funcBody, funcDoc, type GoPackage } from '../../../../../apps/osw/kit/build/src/docs-model/go-source';

interface UsageLine {
	group: CliGroup;
	synopsis: string;
	summary: string;
}

const COMMAND_LINE = /^ {2}(\S.*?)(?:\s{2,}(\S.*))?$/;
/** A summary too long for the column, on the next line */
const CONTINUATION = /^ {20,}(\S.*)$/;

/** `case "apply":` → `applyCmd`; inline cases (`version`, `healthcheck`) have no function; the server itself is `serve` */
function commandFunctions(main: GoPackage): Map<string, string | undefined> {
	const switchBody = funcBody(main, 'main') ?? '';
	const functions = new Map<string, string | undefined>([['', 'serve']]);

	for (const [, names, rest] of switchBody.matchAll(/case ((?:"[^"]+",?\s*)+):([^]*?)(?=\n\s*(?:case |default:))/g)) {
		const fn = /os\.Exit\((\w+Cmd)\(/.exec(rest)?.[1];

		for (const [, name] of names.matchAll(/"([^"]+)"/g)) if (!name.startsWith('-') && name !== 'help') functions.set(name, fn);
	}

	return functions;
}

/**
 * The command lines of `const usage` in main.go: the server's first, the client's after the
 * line that starts with `Client commands`. Other indented lines (not commands) are notes.
 */
function readUsage(main: GoPackage, commands: Set<string>, problems: string[]): { lines: UsageLine[]; clientNotes: string[] } {
	const usage = /const usage = `([\s\S]*?)`/.exec(main.source)?.[1];

	if (!usage) {
		problems.push('cmd/beacon: const usage not found');

		return { lines: [], clientNotes: [] };
	}

	const lines: UsageLine[] = [];
	const clientNotes: string[] = [];
	let group: CliGroup = 'server';

	for (const line of usage.split('\n')) {
		const continuation = CONTINUATION.exec(line);
		const command = COMMAND_LINE.exec(line);
		const name = command?.[1].startsWith('(') ? '' : command?.[1].split(' ')[0];

		if (line.startsWith('Client commands')) group = 'client';
		else if (continuation && lines.length) lines[lines.length - 1].summary = continuation[1];
		else if (command && name !== undefined && commands.has(name)) lines.push({ group, synopsis: name ? command[1] : '', summary: command[2] ?? '' });
		else if (command && group === 'client') clientNotes.push(line.trim());
	}

	return { lines, clientNotes };
}

/** `fs.String("f", os.Getenv("X"), "usage")`, `cc.fs.Bool("wait", false, "usage")`, `cc.fs.Int("limit", 20, "usage")` */
function flagsIn(body: string): CliFlag[] {
	return [...body.matchAll(/\bfs\.(String|Bool|Int)\("([\w-]+)",\s*(.+?),\s*"([^"]*)"\)/g)].map(([, type, name, value, description]) => ({
		name,
		type: type.toLowerCase() as CliFlag['type'],
		default: value.replace(/^os\.Getenv\("(\w+)"\)$/, '$$$1').replace(/^"(.*)"$/, '$1'),
		description,
	}));
}

/**
 * The flags a command function defines, and those of the package's functions it calls
 * (`newClientCmd` adds `--json`, `control` adds `--wait` for cancel and resume).
 */
function flagsOf(cmd: GoPackage, fn: string, seen = new Set<string>()): CliFlag[] {
	seen.add(fn);

	const body = funcBody(cmd, fn) ?? '';
	const callees = [...new Set([...body.matchAll(/(?<![.\w])(\w+)\(/g)].map(([, name]) => name))].filter(
		(name) => !seen.has(name) && funcBody(cmd, name) !== undefined,
	);
	const flags = [...flagsIn(body), ...callees.flatMap((name) => flagsOf(cmd, name, seen))];

	return flags.filter((flag, index) => flags.findIndex((other) => other.name === flag.name) === index);
}

/** `const runUsage`'s indented lines: the forms of `run WHAT` */
function formsOf(cmd: GoPackage, name: string): string[] {
	const usage = new RegExp(`const ${name}Usage = \`([\\s\\S]*?)\``).exec(cmd.source)?.[1] ?? '';

	return usage
		.split('\n')
		.filter((line) => /^ {2}\S/.test(line))
		.map((line) => line.trim().replace(/\s{2,}/, '  # '));
}

const sentence = (text: string) => text.toLowerCase().replace(/[.\s]+$/, '');

/**
 * A command function's doc comment as details. Its first line names the command
 * (`whoamiCmd: beacon whoami — the token's name.`); the part after the dash is kept unless
 * it only repeats the usage summary.
 */
function detailsOf(cmd: GoPackage, fn: string, summary: string): string {
	const [first = '', ...rest] = funcDoc(cmd, fn) ?? [];
	const lead = first.startsWith(`${fn}:`) ? first.replace(/^\w+: beacon [^—]*(?:— )?/, '') : first;
	const text = docMarkdown([lead, ...rest], { name: fn }).trim();
	const [firstSentence = '', ...more] = text.split(/(?<=\.)\s+/);
	const details = sentence(firstSentence) === sentence(summary) ? more.join(' ') : text;

	return details.charAt(0).toUpperCase() + details.slice(1);
}

/** The CLI reference: commands and summaries from the usage text, flags and details from each command's function */
export function cliReference(cmd: GoPackage, problems: string[]): Cli {
	const functions = commandFunctions(cmd);
	const { lines, clientNotes } = readUsage(cmd, new Set(functions.keys()), problems);
	const listed = new Set(lines.map((line) => (line.synopsis ? line.synopsis.split(' ')[0] : '')));

	[...functions.keys()].filter((name) => !listed.has(name)).forEach((name) => problems.push(`cmd/beacon: the "${name}" command is missing from the usage text`));

	const commands = lines.map(({ group, synopsis, summary }): CliCommand => {
		const name = synopsis.split(' ')[0];
		const fn = functions.get(name);

		return {
			name,
			group,
			synopsis,
			summary,
			details: fn ? detailsOf(cmd, fn, summary) : '',
			forms: formsOf(cmd, name),
			flags: fn ? flagsOf(cmd, fn) : [],
		};
	});

	return { commands, clientNotes: clientNotes.join(' ') };
}
