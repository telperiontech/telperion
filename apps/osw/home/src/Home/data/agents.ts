import { REPO_URL } from './library-urls';

/** Shell path of the AI agents page (the home remote's route is `/{ai}?`) */
export const AGENTS_PATH = '/ai';

/** Title and meta description of the AI agents page */
export const agentsPage = {
	title: 'Use with AI agents',
	description:
		'Install the telperion Claude Code plugin: Claude learns every @telperion/* library and reuses them before writing helpers.',
} as const;

/** The Claude Code plugin this repository ships (see docs/CLAUDE-PLUGIN.md) */
export const claudePlugin = {
	marketplace: 'telperion',
	plugin: 'telperion',
	skill: 'telperion-libraries',
	addMarketplace: '/plugin marketplace add telperiontech/telperion',
	install: '/plugin install telperion@telperion',
	update: '/plugin marketplace update telperion',
	reload: '/reload-plugins',
	sourceUrl: `${REPO_URL}/tree/main/plugins/telperion`,
	skillUrl: `${REPO_URL}/blob/main/plugins/telperion/skills/telperion-libraries/SKILL.md`,
	docsUrl: `${REPO_URL}/blob/main/docs/CLAUDE-PLUGIN.md`,
	/** `~/.claude/settings.json`: Claude Code keeps marketplaces outside Anthropic's on manual updates by default */
	autoUpdateSettings: JSON.stringify(
		{
			extraKnownMarketplaces: {
				telperion: {
					source: { source: 'github', repo: 'telperiontech/telperion' },
					autoUpdate: true,
				},
			},
			enabledPlugins: { 'telperion@telperion': true },
		},
		null,
		2
	),
} as const;

/** Agents the catalog is planned for, shown as "coming soon" */
export const upcomingAgents = ['OpenAI Codex', 'GitHub Copilot', 'Cursor', 'Gemini CLI'] as const;
