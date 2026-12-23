import { scaleLinear } from 'd3-scale';

import type { ChartValue } from '../data/values';
import { MarkRules, type Mark, type Scene, type SceneSize } from './scene';

/** What a sparkline draws */
export type SparklineKind = 'line' | 'columns';

/**
 * The scene of `<tpc-sparkline>`: no axes, grid or legend. A line spans the data's own range (it shows the
 * trend), the last point marked; columns start at zero.
 */
export class SparklineScene {
  /** The one series' key in the scene */
  static readonly SERIES = 'value';

  /** Builds a sparkline scene, `MarkRules.DOT` + ring inset so the last dot is never clipped */
  static build(values: readonly ChartValue[], { width, height }: SceneSize, kind: SparklineKind): Scene {
    const numbers = values.filter((value): value is number => value !== null);
    const inset = MarkRules.DOT + MarkRules.RING;
    const [low, high] = { line: [Math.min(...numbers), Math.max(...numbers)], columns: [Math.min(0, ...numbers), Math.max(0, ...numbers)] }[kind];
    const domain = numbers.length === 0 || low === high ? [Math.min(0, low ?? 0), Math.max(1, high ?? 1)] : [low ?? 0, high ?? 1];
    const y = scaleLinear().domain(domain).range([height - inset, inset]);
    const step = (width - inset * 2) / Math.max(1, values.length - (kind === 'line' ? 1 : 0));
    const x = (index: number) => inset + index * step + (kind === 'columns' ? step / 2 : 0);
    const marks = { line: () => SparklineScene.#line(values, x, y), columns: () => SparklineScene.#columns(values, x, y, step) }[kind]();

    return {
      width,
      height,
      orientation: 'vertical',
      ticks: [],
      baseline: y(0),
      categories: [],
      grid: [],
      zero: { x1: 0, y1: y(0), x2: width, y2: y(0) },
      marks,
      legend: [],
    };
  }

  static #line(values: readonly ChartValue[], x: (index: number) => number, y: (value: number) => number): Mark[] {
    const points = values.flatMap((value, index) => [x(index), value === null ? Number.NaN : y(value)]);
    const last = values.reduce<number>((found, value, index) => (value === null ? found : index), -1);
    const dots: Mark[] = last < 0 ? [] : [{ type: 'dot', series: SparklineScene.SERIES, category: String(last), x: x(last), y: y(values[last] ?? 0) }];

    return [{ type: 'line', series: SparklineScene.SERIES, points }, ...dots];
  }

  static #columns(values: readonly ChartValue[], x: (index: number) => number, y: (value: number) => number, step: number): Mark[] {
    const width = Math.max(1, Math.min(MarkRules.MAX_BAR, step - MarkRules.GAP));

    return values.flatMap((value, index) =>
      value === null
        ? []
        : [{
            type: 'bar' as const,
            series: SparklineScene.SERIES,
            category: String(index),
            x: x(index) - width / 2,
            y: Math.min(y(value), y(0)),
            width,
            height: Math.abs(y(value) - y(0)),
            end: value >= 0 ? ('top' as const) : ('bottom' as const),
          }],
    );
  }
}
