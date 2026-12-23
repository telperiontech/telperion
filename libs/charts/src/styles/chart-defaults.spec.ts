import { chartColorProblems } from '../colors/chart-colors';

import { ChartDefaults } from './chart-defaults';

describe('ChartDefaults.PALETTE', () => {
  it('has eight colours, in light and dark', () => {
    expect(ChartDefaults.PALETTE).toHaveLength(8);
  });

  it('passes every chart colour check in light, on white', () => {
    expect(chartColorProblems(ChartDefaults.PALETTE.map(([light]) => light), { surface: '#ffffff' })).toEqual([]);
  });

  it('passes every chart colour check in dark, on #191919', () => {
    expect(chartColorProblems(ChartDefaults.PALETTE.map(([, dark]) => dark), { surface: '#191919', scheme: 'dark' })).toEqual([]);
  });
});
