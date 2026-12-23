import { pageTitle, SITE_TITLE, usePageMeta } from '@osw/docs';
import { AgentsHero } from './AgentsHero';
import { agentsPage } from '../data';
import { HowItStaysFresh } from './HowItStaysFresh';
import { InstallSteps } from './InstallSteps';
import { KeepUpdated } from './KeepUpdated';
import { PluginAnatomy } from './PluginAnatomy';
import { UpcomingAgents } from './UpcomingAgents';
import { WhatItDoes } from './WhatItDoes';

/** `/ai`: how to use the libraries with AI coding agents (Claude Code today) */
export function AgentsPage() {
	usePageMeta(pageTitle(agentsPage.title, SITE_TITLE), AgentsPage, agentsPage.description);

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
