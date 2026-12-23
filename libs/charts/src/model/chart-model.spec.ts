import { ChartModels } from './chart-model';

const categories = [
  { key: 'jan', label: 'Jan', longLabel: 'January 2026' },
  { key: 'feb', label: 'Feb', longLabel: 'February 2026' },
];

describe('ChartModels', () => {
  it('lifts values into major units, one per category', () => {
    const model = ChartModels.from({ categories, series: [{ key: 'mrr', name: 'MRR', values: [980000] }], currency: 'EUR' });

    expect(model.series[0]?.values).toEqual([9800, null]);
  });

  it('draws at most eight series', () => {
    const series = Array.from({ length: 9 }, (_, index) => ({ key: `s${index}`, name: `S${index}`, values: [1, 2] }));

    expect(ChartModels.from({ categories, series }).series).toHaveLength(8);
  });

  it('describes a category with every value', () => {
    const model = ChartModels.from({
      categories,
      series: [
        { key: 'a', name: 'Invoiced', values: [0, 1010000] },
        { key: 'b', name: 'Paid', values: [0, null] },
      ],
      currency: 'EUR',
      locale: 'en',
    });

    expect(ChartModels.describe(model, 1)).toBe('February 2026: Invoiced €10,100.00, Paid –');
  });
});
