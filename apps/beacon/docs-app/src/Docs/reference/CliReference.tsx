import { CodeBlock, CodeLine, DataTable, Markdown } from '@osw/docs';
import { Code } from '@osw/react';
import type { CliCommand, CliGroup } from '../../model/types';
import { model } from '../model';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const flagName = (name: string) => (name.length === 1 ? `-${name}` : `--${name}`);
const GROUPS: { group: CliGroup; title: string; intro: string }[] = [
	{ group: 'server', title: 'Server', intro: 'Next to the database, e.g. `docker exec beacon beacon apply`.' },
	{ group: 'client', title: 'Client', intro: "A running Beacon's `/api/v1`, at `$BEACON_URL` with the token in `$BEACON_TOKEN`." },
];

function Command({ command }: { command: CliCommand }) {
	const id = `command-${command.name || 'server'}`;

	return (
		<section aria-labelledby={id} className="mt-8">
			<h3 id={id} className="scroll-mt-20 text-base font-semibold tracking-tight">{command.name || 'Server'}</h3>
			<CodeLine code={`beacon ${command.synopsis}`.trim()} language="sh" prompt="$" className="mt-3 max-w-xl bg-neutral-10" />
			<p className="mt-3 text-[15px] text-neutral-660">{capitalize(command.summary)}.</p>
			{command.details && <Markdown source={command.details} />}
			{command.forms.length > 0 && <CodeBlock code={command.forms.map((form) => `beacon ${command.name} ${form}`).join('\n')} language="sh" className="mt-4" />}
			{command.flags.length > 0 && (
				<DataTable
					className="mt-4"
					header={['Flag', 'Default', 'Meaning']}
					rows={command.flags.map((flag) => [
						<Code key="name" code={flagName(flag.name)} />,
						flag.default ? <Code key="default" code={flag.default} /> : <span key="default" className="text-neutral-270">none</span>,
						capitalize(flag.description),
					])}
				/>
			)}
		</section>
	);
}

/** Commands of the `beacon` binary, server and client: the usage text and each command's function in `cmd/beacon` */
export function CliReference() {
	return (
		<>
			{GROUPS.map(({ group, title, intro }) => (
				<section key={group} aria-labelledby={`commands-${group}`} className="mt-10">
					<h2 id={`commands-${group}`} className="scroll-mt-20 text-lg font-semibold tracking-tight">{title}</h2>
					<Markdown source={group === 'client' ? `${intro} ${model.cli.clientNotes}` : intro} />
					{model.cli.commands
						.filter((command) => command.group === group)
						.map((command) => <Command key={command.name} command={command} />)}
				</section>
			))}
		</>
	);
}
