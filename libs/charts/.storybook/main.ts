import type { StorybookConfig } from '@storybook/web-components-vite';

const config: StorybookConfig = {
	stories: ['../src/**/*.@(mdx|stories.@(js|jsx|ts|tsx))'],
	addons: ['@storybook/addon-essentials'],
	framework: {
		name: '@storybook/web-components-vite',
		options: {
			builder: {
				viteConfigPath: 'libs/charts/vite.config.storybook.ts',
			},
		},
	},
	core: {
		disableTelemetry: true,
	},
};

export default config;
