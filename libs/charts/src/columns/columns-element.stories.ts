import type { Meta, StoryObj } from '@storybook/web-components';
import { html } from 'lit';

import './index';

import { StoryData } from '../stories/story-data';

interface Args {
	label: string;
	currency: string;
	locale: string;
	stacked: boolean;
	engine: 'svg' | 'canvas';
	series: 1 | 2 | 3;
}

const meta: Meta<Args> = {
	title: 'Charts/Columns',
	component: 'tpc-columns',
	args: { label: 'Monthly revenue', currency: 'EUR', locale: 'en', stacked: false, engine: 'svg', series: 2 },
	argTypes: {
		engine: { control: { type: 'inline-radio' }, options: ['svg', 'canvas'] },
		series: { control: { type: 'inline-radio' }, options: [1, 2, 3] },
		locale: { control: { type: 'inline-radio' }, options: ['en', 'tr', 'de'] },
	},
	render: ({ label, currency, locale, stacked, engine, series }) => html`
		<tpc-columns label=${label} currency=${currency} locale=${locale} ?stacked=${stacked} engine=${engine}>
			${StoryData.months.map(({ label, longLabel }) => html`<tpc-category label=${label} long-label=${longLabel}></tpc-category>`)}
			<tpc-series name="Invoiced" .values=${StoryData.invoiced}></tpc-series>
			${series > 1 ? html`<tpc-series name="Paid" .values=${StoryData.paid}></tpc-series>` : null}
			${series > 2 ? html`<tpc-series name="Refunded" .values=${StoryData.refunded}></tpc-series>` : null}
		</tpc-columns>
	`,
};

export default meta;

type Story = StoryObj<Args>;

export const SingleSeries: Story = { args: { series: 1 } };

export const TwoSeries: Story = {};

export const Stacked: Story = { args: { series: 3, stacked: true } };

export const Canvas: Story = { args: { engine: 'canvas' } };

/** The series colours come from CSS: a product maps the default slots to its own palette */
export const ProductColours: Story = {
	decorators: [(story) => html`<div style="--tpc-series-default-color-1: #7c3aed; --tpc-series-default-color-2: #059669">${story()}</div>`],
};

/** The JS API writes the children, so binding arrays and writing markup end in the same flow */
export const JsApi: Story = {
	render: ({ label, currency, locale, stacked, engine }) => html`
		<tpc-columns
			label=${label}
			currency=${currency}
			locale=${locale}
			?stacked=${stacked}
			engine=${engine}
			.categories=${StoryData.months.slice(0, 6)}
			.series=${[
				{ name: 'Invoiced', values: StoryData.invoiced.slice(0, 6) },
				{ name: 'Paid', values: StoryData.paid.slice(0, 6), style: { color: '#e11d48' } },
			]}
		></tpc-columns>
	`,
};
