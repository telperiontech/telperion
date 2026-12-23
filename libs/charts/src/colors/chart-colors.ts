import { contrastRatio } from '@telperion/js-utils/color/contrast-ratio';
import { deltaE } from '@telperion/js-utils/color/delta-e';
import { toOklch } from '@telperion/js-utils/color/oklab';


/** Which colour scheme a set of series colours is for: it picks the lightness band */
export type ChartColorScheme = 'light' | 'dark';

/** What a chart's series colours are checked for */
export type ChartColorCheck = 'lightness' | 'chroma' | 'color-vision' | 'normal-vision' | 'contrast';

/** Which pairs of series colours must stay apart: neighbours (lines, bars, stacks) or every pair (scatter, maps) */
export type ChartColorPairs = 'adjacent' | 'all';

/** The range each check accepts, `[minimum, maximum]` */
export type ChartColorLimits = Readonly<Record<ChartColorCheck, readonly [minimum: number, maximum: number]>>;

/** How to check a chart's series colours */
export interface ChartColorOptions {
  /** The chart's background, `#rgb` or `#rrggbb` */
  readonly surface: string;
  /** Which scheme the colours are for: it picks the lightness band. Default `light` */
  readonly scheme?: ChartColorScheme;
  /** Which pairs must stay apart. Default `adjacent` */
  readonly pairs?: ChartColorPairs;
  /** Ranges to use instead of {@link CHART_COLOR_LIMITS}, e.g. `{ 'color-vision': [6, Infinity] }` with direct labels */
  readonly limits?: Partial<ChartColorLimits>;
}

/** A series colour, or a pair of them, outside the range of a check */
export interface ChartColorProblem {
  readonly check: ChartColorCheck;
  /** The colour, or the pair, as given */
  readonly colors: readonly string[];
  /** Their positions in the series order */
  readonly series: readonly number[];
  readonly scheme: ChartColorScheme;
  /** For `color-vision`: the deficiency it was simulated for */
  readonly vision?: 'protan' | 'deutan';
  /** What it measured: OKLCH lightness or chroma, OKLab ΔE ×100, or the WCAG contrast ratio */
  readonly value: number;
  /** The range the check accepts */
  readonly limit: readonly [minimum: number, maximum: number];
}

/**
 * The default ranges for chart series colours, by scheme
 *
 * | Check | Light | Dark |
 * | --- | --- | --- |
 * | `lightness` (OKLCH L) | 0.43–0.78 | 0.48–0.70 |
 * | `chroma` (OKLCH C) | ≥ 0.10 | ≥ 0.10 |
 * | `color-vision` (ΔE ×100, protan and deutan) | ≥ 8 | ≥ 8 |
 * | `normal-vision` (ΔE ×100) | ≥ 15 | ≥ 15 |
 * | `contrast` against the surface | ≥ 3:1 | ≥ 3:1 |
 */
export const CHART_COLOR_LIMITS: Readonly<Record<ChartColorScheme, ChartColorLimits>> = Object.freeze({
  light: { lightness: [0.43, 0.78], chroma: [0.1, Infinity], 'color-vision': [8, Infinity], 'normal-vision': [15, Infinity], contrast: [3, Infinity] },
  dark: { lightness: [0.48, 0.7], chroma: [0.1, Infinity], 'color-vision': [8, Infinity], 'normal-vision': [15, Infinity], contrast: [3, Infinity] },
});

interface Measure {
  readonly check: ChartColorCheck;
  readonly at: readonly number[];
  readonly value: number;
  readonly vision?: 'protan' | 'deutan';
}

/**
 * The series colours of a chart that are hard to see or to tell apart: empty when all pass
 *
 * Each colour must sit in the scheme's lightness band, have enough chroma not to read as grey and keep 3:1
 * against the surface; neighbours (or, with `pairs: 'all'`, every pair) must stay apart for normal vision and
 * for protan and deutan readers (Machado et al. 2009). For a test: `expect(chartColorProblems(colors, options)).toEqual([])`.
 *
 * #### Example
 * ```typescript
 * import { chartColorProblems } from "@telperion/charts/colors";
 *
 * chartColorProblems(['#257de0', '#d9581c', '#00866c'], { surface: '#ffffff' }); // []
 * chartColorProblems(['#ffd400'], { surface: '#ffffff' }); // lightness 0.88 and contrast 1.4: too light on white
 * ```
 *
 * @param colors - The series colours in their order, `#rgb` or `#rrggbb`
 * @param options - The surface, the scheme, the pairs and any ranges to override
 * @returns The problems, in the order of the checks
 */
export function chartColorProblems(colors: readonly string[], { surface, scheme = 'light', pairs = 'adjacent', limits = {} }: ChartColorOptions): ChartColorProblem[] {
  const ranges: ChartColorLimits = { ...CHART_COLOR_LIMITS[scheme], ...limits };
  const indexes = colors.map((_, index) => index);
  const pairList = indexes.flatMap(first => indexes.filter(second => (pairs === 'all' ? second > first : second === first + 1)).map(second => [first, second] as const));
  const visions = ['protan', 'deutan'] as const;
  const color = (index: number) => colors[index] ?? '';
  const measures: readonly Measure[] = [
    ...indexes.map(index => ({ check: 'lightness' as const, at: [index], value: toOklch(color(index))[0] })),
    ...indexes.map(index => ({ check: 'chroma' as const, at: [index], value: toOklch(color(index))[1] })),
    ...visions.flatMap(vision => pairList.map(([first, second]) => ({ check: 'color-vision' as const, vision, at: [first, second], value: deltaE(color(first), color(second), vision) }))),
    ...pairList.map(([first, second]) => ({ check: 'normal-vision' as const, at: [first, second], value: deltaE(color(first), color(second)) })),
    ...indexes.map(index => ({ check: 'contrast' as const, at: [index], value: contrastRatio(color(index), surface) })),
  ];

  return measures
    .filter(({ check, value }) => value < ranges[check][0] || value > ranges[check][1])
    .map(({ check, at, value, vision }) => ({ check, colors: at.map(color), series: at, scheme, ...(vision ? { vision } : {}), value, limit: ranges[check] }));
}
