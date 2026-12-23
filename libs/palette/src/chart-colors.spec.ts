import { CHART_COLOR_LIMITS, chartColorProblems } from './chart-colors';
import { ThemePalette } from './theme-palette';

const LIGHT = ['#257de0', '#d9581c', '#00866c', '#b07800', '#d6407f', '#008a17', '#6a4ce2', '#d9302f'];
const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

describe('chartColorProblems', () => {
  it('passes a validated categorical order in light and dark', () => {
    expect(chartColorProblems(LIGHT, { surface: '#ffffff' })).toEqual([]);
    expect(chartColorProblems(DARK, { surface: '#191919', scheme: 'dark' })).toEqual([]);
  });

  it('finds a yellow too light for a white chart', () => {
    const checks = chartColorProblems(['#257de0', '#ffd400'], { surface: '#ffffff' }).map(({ check, colors }) => [check, colors]);

    expect(checks).toEqual([
      ['lightness', ['#ffd400']],
      ['contrast', ['#ffd400']],
    ]);
  });

  it('finds neighbours that colour-blind readers cannot tell apart', () => {
    const problems = chartColorProblems(['#00cc00', '#ffd400'], { surface: '#191919', scheme: 'dark' });

    expect(problems).toContainEqual(expect.objectContaining({ check: 'color-vision', colors: ['#00cc00', '#ffd400'], series: [0, 1], vision: 'protan', limit: [8, Infinity] }));
  });

  it('finds neighbours too alike for anyone', () => {
    expect(chartColorProblems(['#257de0', '#2a80e0'], { surface: '#ffffff' })).toContainEqual(expect.objectContaining({ check: 'normal-vision', series: [0, 1] }));
  });

  it('checks only neighbours, unless every pair is asked for', () => {
    const colors = ['#257de0', '#d9581c', '#2a80e0'];

    expect(chartColorProblems(colors, { surface: '#ffffff' })).toEqual([]);
    expect(chartColorProblems(colors, { surface: '#ffffff', pairs: 'all' })).toContainEqual(expect.objectContaining({ check: 'normal-vision', series: [0, 2] }));
  });

  it('takes other ranges', () => {
    const problems = chartColorProblems(['#00cc00', '#ffd400'], { surface: '#000000', scheme: 'dark', limits: { 'color-vision': [6, Infinity], lightness: [0, 1] } });

    expect(problems.filter(({ check }) => check === 'color-vision' || check === 'lightness')).toEqual([]);
  });

  it('keeps the default ranges frozen', () => {
    expect(Object.isFrozen(CHART_COLOR_LIMITS)).toBe(true);
    expect(CHART_COLOR_LIMITS.dark.lightness).toEqual([0.48, 0.7]);
  });
});

describe('ThemePalette.chartProblems', () => {
  const palette = new ThemePalette({ colors: { tertiary: '#6c5ce7', quaternary: '#e3457e', primary: '#f5b700' }, black: '#111111', white: '#ffffff', dark: 'swap-ends' });

  it('checks tokens in both schemes, against a surface token', () => {
    expect(palette.chartProblems(['tertiary', 'quaternary'], { surface: 'white' })).toEqual([]);
  });

  it('reports problems by token and scheme', () => {
    const problems = palette.chartProblems(['primary', 'tertiary'], { surface: 'white' });

    expect(problems).toContainEqual(expect.objectContaining({ check: 'lightness', colors: ['primary'], scheme: 'light' }));
    expect(problems.every(({ colors }) => colors.every(token => ['primary', 'tertiary'].includes(token)))).toBe(true);
  });

  it('checks the schemes asked for', () => {
    expect(new Set(palette.chartProblems(['primary'], { surface: 'white' }, ['dark']).map(({ scheme }) => scheme))).toEqual(new Set(['dark']));
  });
});
