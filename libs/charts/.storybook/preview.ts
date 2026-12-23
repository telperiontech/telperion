import type { Preview } from '@storybook/web-components';
import { html } from 'lit';

/** A colour-scheme toolbar: the charts follow `color-scheme`, so dark mode is one property on the wrapper */
const preview: Preview = {
	globalTypes: {
		scheme: {
			description: 'Colour scheme',
			toolbar: { title: 'Scheme', icon: 'mirror', items: ['light', 'dark'], dynamicTitle: true },
		},
	},
	initialGlobals: { scheme: 'light' },
	decorators: [
		(story, { globals }) => html`
			<div style="color-scheme: ${globals['scheme']}; background: Canvas; color: CanvasText; padding: 1.5rem; font-family: system-ui, sans-serif; max-width: 48rem">
				${story()}
			</div>
		`,
	],
	parameters: {
		layout: 'fullscreen',
	},
};

export default preview;
