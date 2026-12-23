import type { Meta, StoryObj } from '@storybook/web-components';
import { html } from 'lit';

import './index';

import { StoryData } from '../stories/story-data';

interface Args {
	label: string;
	currency: string;
	engine: 'svg' | 'canvas';
	series: 1 | 2;
	months: number;
}

const meta: Meta<Args> = {
	title: 'Charts/Line',
	component: 'tpc-line',
	args: { label: 'Monthly revenue', currency: 'EUR', engine: 'svg', series: 2, months: 12 },
	argTypes: {
		engine: { control: { type: 'inline-radio' }, options: ['svg', 'canvas'] },
		series: { control: { type: 'inline-radio' }, options: [1, 2] },
		months: { control: { type: 'range', min: 1, max: 12 } },
	},
	render: ({ label, currency, engine, series, months }) => html`
		<tpc-line label=${label} currency=${currency} engine=${engine}>
			${StoryData.months.slice(0, months).map(({ label, longLabel }) => html`<tpc-category label=${label} long-label=${longLabel}></tpc-category>`)}
			<tpc-series name="Invoiced" .values=${StoryData.invoiced.slice(0, months)}></tpc-series>
			${series > 1 ? html`<tpc-series name="Paid" .values=${StoryData.paid.slice(0, months)}></tpc-series>` : null}
		</tpc-line>
	`,
};

export default meta;

type Story = StoryObj<Args>;

export const SingleSeries: Story = { args: { series: 1 } };

export const TwoSeries: Story = {};

export const Canvas: Story = { args: { engine: 'canvas' } };
