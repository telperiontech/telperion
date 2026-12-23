import { formatMoney } from '@telperion/js-utils/string/format-money';

/** Shared sample data for the stories: a year of monthly figures in the currency's minor unit */
export class StoryData {
	static readonly months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((label, index) => ({
		label,
		longLabel: new Date(2026, index, 1).toLocaleDateString('en', { month: 'long', year: 'numeric' }),
	}));

	static readonly invoiced = [420000, 380000, 510000, 465000, 530000, 610000, 580000, 495000, 640000, 700000, 655000, 820000];
	static readonly paid = [400000, 350000, 470000, 430000, 520000, 560000, 540000, 470000, 600000, 640000, 610000, 760000];
	static readonly refunded = [12000, 8000, 15000, 22000, 9000, 18000, 11000, 7000, 25000, 14000, 19000, 30000];

	/** The sum of minor-unit values, formatted in the currency */
	static total(values: readonly number[], currency: string): string {
		return formatMoney(values.reduce((sum, value) => sum + value, 0), currency, { locale: 'en' });
	}
}
