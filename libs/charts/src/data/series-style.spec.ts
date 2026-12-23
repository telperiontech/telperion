import { SeriesStyle } from './series-style';

describe('SeriesStyle.property', () => {
  it('maps camelCase keys to --tpc-series- custom properties', () => {
    expect(SeriesStyle.property('color')).toBe('--tpc-series-color');
    expect(SeriesStyle.property('borderColor')).toBe('--tpc-series-border-color');
  });
});
