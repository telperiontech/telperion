import type { ReactNode } from 'react';
import { claudePlugin } from '../data';
import { CodeLine } from '../ui';
import { Section } from './Section';

export const INSTALL_ID = 'install';

const steps: { title: string; text: ReactNode; command?: string }[] = [
	{
		title: 'Add the marketplace',
		text: 'In Claude Code, in any project, register this repository as a plugin marketplace.',
		command: claudePlugin.addMarketplace,
	},
	{
		title: 'Install the plugin',
		text: 'Install it for your user, so it is on in every project.',
		command: claudePlugin.install,
	},
	{
		title: 'Keep coding',
		text: (
			<>
				Ask for what you need as usual. When a task touches something a Telperion library covers, Claude reaches for it. Run{' '}
				<code className="font-mono text-xs">{claudePlugin.reload}</code> or restart Claude Code if the session was already open.
			</>
		),
	},
];

export function InstallSteps() {
	return (
		<Section id={INSTALL_ID} title="Install in Claude Code" lead="Two commands, typed into the Claude Code prompt.">
			<ol className="flex flex-col gap-4">
				{steps.map((step, index) => (
					<li key={step.title} className="flex gap-4 rounded-xl border border-neutral-40 bg-white p-5">
						<span
							aria-hidden="true"
							className="grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary-550 to-secondary-550 font-mono text-sm font-semibold text-white"
						>
							{index + 1}
						</span>
						<div className="min-w-0 flex-1">
							<h3 className="font-semibold text-neutral-900">{step.title}</h3>
							<p className="mt-1 text-sm text-neutral-660">{step.text}</p>
							{step.command && <CodeLine code={step.command} language="sh" prompt=">" className="mt-3 bg-neutral-10" />}
						</div>
					</li>
				))}
			</ol>
		</Section>
	);
}
