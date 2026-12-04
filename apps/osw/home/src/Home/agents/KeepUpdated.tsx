import { claudePlugin } from '../data';
import { Code, CodeLine } from '../ui';
import { Section } from './Section';

export function KeepUpdated() {
	return (
		<Section
			id="updates"
			title="Stay up to date"
			lead="Every change merged to the catalog is a new plugin version. Claude Code only updates marketplaces outside Anthropic's when you ask it to, so turn on auto-update once."
		>
			<div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
				<div className="min-w-0">
					<h3 className="font-semibold text-neutral-900">Auto-update</h3>
					<p className="mt-1 text-sm text-neutral-660">
						In <code className="font-mono text-xs">~/.claude/settings.json</code>, or under <strong>Marketplaces</strong> in{' '}
						<code className="font-mono text-xs">/plugin</code>. Claude Code then refreshes the marketplace within ten minutes of a
						session's first message; the new catalog loads at the next launch.
					</p>
					<Code code={claudePlugin.autoUpdateSettings} language="json" variant="block" copyable className="mt-3 block rounded-lg border border-neutral-40" />
				</div>
				<div className="min-w-0">
					<h3 className="font-semibold text-neutral-900">By hand</h3>
					<p className="mt-1 text-sm text-neutral-660">Pull the latest catalog whenever you like.</p>
					<CodeLine code={claudePlugin.update} language="sh" prompt=">" className="mt-3 bg-neutral-10" />
				</div>
			</div>
		</Section>
	);
}
