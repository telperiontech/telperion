import type { Meta, StoryObj } from '@storybook/web-components';
import { html } from 'lit';

import './index';

interface Args {
	value: number;
	max: number;
	label: string;
}

const meta: Meta<Args> = {
	title: 'Charts/Meter',
	component: 'tpc-meter',
	args: { value: 72, max: 100, label: 'Storage used' },
	argTypes: { value: { control: { type: 'range', min: 0, max: 120 } } },
	render: ({ value, max, label }) => html`
		<div style="display: grid; gap: 0.5rem; max-width: 20rem">
			<span>${label}: ${value} of ${max} GB</span>
			<tpc-meter value=${value} max=${max} label=${label}></tpc-meter>
		</div>
	`,
};

export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};

export const Full: Story = { args: { value: 120 } };

export const Coloured: Story = {
	decorators: [(story) => html`<div style="--tpc-meter-color: #e11d48">${story()}</div>`],
};
