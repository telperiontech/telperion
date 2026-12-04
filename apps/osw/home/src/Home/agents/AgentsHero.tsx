import { claudePlugin } from '../data';
import { HeroBackdrop } from '../hero/HeroBackdrop';
import { ExternalLink, Icon, scrollToSection } from '../ui';
import { INSTALL_ID } from './InstallSteps';

export function AgentsHero() {
	return (
		<section className="relative isolate overflow-hidden px-4 pt-20 pb-16 sm:px-6 sm:pt-28">
			<HeroBackdrop />

			<div className="mx-auto max-w-3xl text-center">
				<span className="inline-flex items-center gap-1.5 rounded-full border border-secondary-150 bg-secondary-70 px-3 py-1 text-xs font-medium text-secondary-710">
					<Icon name="smart_toy" size={14} />
					Claude Code plugin
				</span>

				<h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance text-neutral-900 sm:text-6xl">
					Your AI agent,{' '}
					<span className="bg-linear-to-r from-primary-550 via-secondary-550 to-tertiary-660 bg-clip-text text-transparent">
						fluent in Telperion
					</span>
				</h1>

				<p className="mx-auto mt-6 max-w-2xl text-lg text-pretty text-neutral-660">
					The <code className="font-mono text-base text-neutral-900">{claudePlugin.plugin}</code> plugin gives Claude a catalog of
					every <code className="font-mono text-base text-neutral-900">@telperion/*</code> library and the go-kit Go module. Before
					it writes a helper, it checks whether one already exists, and reuses it.
				</p>

				<div className="mt-9 flex flex-wrap items-center justify-center gap-3">
					<a
						href={`#${INSTALL_ID}`}
						onClick={scrollToSection(INSTALL_ID)}
						className="inline-flex items-center gap-2 rounded-lg bg-linear-to-r from-primary-550 to-secondary-550 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-secondary-500/25 hover:from-primary-600 hover:to-secondary-600 transition-colors"
					>
						Install the plugin
						<Icon name="arrow_downward" size={18} />
					</a>
					<ExternalLink
						href={claudePlugin.sourceUrl}
						className="inline-flex items-center gap-2 rounded-lg border border-neutral-40 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-900 hover:border-secondary-240 hover:text-secondary-710 transition-colors"
					>
						<Icon brand="github" size={16} />
						View the plugin source
					</ExternalLink>
				</div>
			</div>
		</section>
	);
}
