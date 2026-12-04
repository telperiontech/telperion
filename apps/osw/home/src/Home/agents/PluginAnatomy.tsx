import { claudePlugin, REPO_URL } from '../data';
import { ExternalLink, Icon } from '../ui';
import { Section } from './Section';

const parts = [
	{
		kind: 'Marketplace',
		name: claudePlugin.marketplace,
		icon: 'storefront',
		text: (
			<>
				This GitHub repository. Claude Code reads the plugins it offers from{' '}
				<code className="font-mono text-xs">.claude-plugin/marketplace.json</code>.
			</>
		),
		href: `${REPO_URL}/blob/main/.claude-plugin/marketplace.json`,
		tone: 'border-primary-150 bg-primary-70 text-primary-670',
	},
	{
		kind: 'Plugin',
		name: claudePlugin.plugin,
		icon: 'extension',
		text: <>What you install. It bundles the skill and turns it on in every project.</>,
		href: claudePlugin.sourceUrl,
		tone: 'border-secondary-150 bg-secondary-70 text-secondary-670',
	},
	{
		kind: 'Skill',
		name: claudePlugin.skill,
		icon: 'menu_book',
		text: <>The catalog itself: when to use it, a table of the packages and one reference file per package.</>,
		href: claudePlugin.skillUrl,
		tone: 'border-tertiary-160 bg-tertiary-70 text-tertiary-700',
	},
];

/** Names the three pieces people meet: marketplace → plugin → skill */
export function PluginAnatomy() {
	return (
		<Section id="what-it-is" title="What you install" lead="Three names show up in Claude Code. They nest inside each other.">
			<ol className="grid gap-4 md:grid-cols-3">
				{parts.map((part, index) => (
					<li key={part.kind} className="relative flex flex-col rounded-xl border border-neutral-40 bg-white p-5">
						<div className="flex items-center gap-3">
							<span className={`grid size-10 shrink-0 place-items-center rounded-lg border ${part.tone}`}>
								<Icon name={part.icon} size={22} />
							</span>
							<div className="min-w-0">
								<p className="text-xs font-medium tracking-wide text-neutral-550 uppercase">
									{index + 1}. {part.kind}
								</p>
								<p className="truncate font-mono text-sm font-semibold text-neutral-900">{part.name}</p>
							</div>
						</div>
						<p className="mt-4 flex-1 text-sm text-neutral-660">{part.text}</p>
						<ExternalLink href={part.href} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-secondary-660 hover:underline">
							Source
							<Icon name="arrow_outward" size={14} />
						</ExternalLink>
					</li>
				))}
			</ol>
		</Section>
	);
}
