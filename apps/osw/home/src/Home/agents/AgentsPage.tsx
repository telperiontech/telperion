import { usePageMeta } from '@osw/docs';
import { AgentsHero } from './AgentsHero';
import { HowItStaysFresh } from './HowItStaysFresh';
import { InstallSteps } from './InstallSteps';
import { KeepUpdated } from './KeepUpdated';
import { PluginAnatomy } from './PluginAnatomy';
import { UpcomingAgents } from './UpcomingAgents';
import { WhatItDoes } from './WhatItDoes';

const TITLE = 'Use with AI agents · Telperion Open Source';
const DESCRIPTION =
	'Install the telperion Claude Code plugin: Claude learns every @telperion/* library and reuses them before writing helpers.';

/** `/ai`: how to use the libraries with AI coding agents (Claude Code today) */
export function AgentsPage() {
	usePageMeta(TITLE, AgentsPage, DESCRIPTION);

	return (
		<>
			<AgentsHero />
			<div className="flex flex-col gap-20 px-4 pb-24 sm:px-6">
				<PluginAnatomy />
				<WhatItDoes />
				<InstallSteps />
				<KeepUpdated />
				<HowItStaysFresh />
				<UpcomingAgents />
			</div>
		</>
	);
}
