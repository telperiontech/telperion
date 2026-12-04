import { upcomingAgents } from '../data';
import { Section } from './Section';

export function UpcomingAgents() {
	return (
		<Section id="other-agents" title="Other agents" lead="Claude Code is supported today. Support for more coding agents is on the way.">
			<ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{upcomingAgents.map((agent) => (
					<li
						key={agent}
						className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-neutral-110 bg-white px-4 py-3"
					>
						<span className="font-medium text-neutral-700">{agent}</span>
						<span className="shrink-0 rounded-full border border-neutral-40 bg-neutral-10 px-2 py-0.5 text-xs font-medium text-neutral-660">
							Coming soon
						</span>
					</li>
				))}
			</ul>
		</Section>
	);
}
