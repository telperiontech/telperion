import type { Meta, StoryObj } from '@storybook/web-components';
import { html } from 'lit';

import './index';

import { StoryData } from '../stories/story-data';

interface Args {
	kind: 'line' | 'columns';
	label: string;
	currency: string;
}

const meta: Meta<Args> = {
	title: 'Charts/Sparkline',
	component: 'tpc-sparkline',
	args: { kind: 'line', label: 'Revenue this year', currency: 'EUR' },
	argTypes: { kind: { control: { type: 'inline-radio' }, options: ['line', 'columns'] } },
	render: ({ kind, label, currency }) => html`
		<p style="display: flex; gap: 0.75rem; align-items: center; margin: 0">
			<span>Revenue</span>
			<tpc-sparkline kind=${kind} label=${label} currency=${currency} .values=${StoryData.invoiced}></tpc-sparkline>
			<strong>${StoryData.total(StoryData.invoiced, currency)}</strong>
		</p>
	`,
};

export default meta;

type Story = StoryObj<Args>;

export const Line: Story = {};

export const Columns: Story = { args: { kind: 'columns' } };

export const Coloured: Story = {
	decorators: [(story) => html`<div style="--tpc-sparkline-color: #059669">${story()}</div>`],
};
