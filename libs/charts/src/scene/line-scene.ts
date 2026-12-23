import type { ChartModel } from '../model/chart-model';
import { SceneAxes } from './axes';
import type { Mark, Scene, SceneSize } from './scene';

/** The scenes of `<tpc-line>` and `<tpc-area>`: one 2px line per series through the band centres, the last point marked */
export class LineScene {
  /** Builds a line (`area: false`) or area (`area: true`) scene */
  static build(model: ChartModel, { width, height }: SceneSize, area: boolean): Scene {
    const axes = SceneAxes.build(model, SceneAxes.extent(model.series.flatMap(({ values }) => values)), width, height, 'vertical');
    const lines = model.series.map(({ key, values }) => ({
      key,
      points: axes.categories.flatMap((band, index) => {
        const value = values[index] ?? null;

        return [band.center, value === null ? Number.NaN : axes.value(value)];
      }),
      last: LineScene.#last(values),
    }));
    const fills: Mark[] = area ? lines.map(({ key, points }) => ({ type: 'area', series: key, points, base: axes.baseline })) : [];
    const strokes: Mark[] = lines.map(({ key, points }) => ({ type: 'line', series: key, points }));
    const dots: Mark[] = lines.flatMap(({ key, points, last }) =>
      last < 0 ? [] : [{ type: 'dot' as const, series: key, category: axes.categories[last]?.key ?? '', x: points[last * 2] ?? 0, y: points[last * 2 + 1] ?? 0 }],
    );

    return {
      width,
      height,
      orientation: 'vertical',
      ticks: axes.ticks,
      baseline: axes.baseline,
      categories: axes.categories,
      grid: axes.grid,
      zero: axes.zero,
      marks: [...fills, ...strokes, ...dots],
      legend: model.series.length > 1 ? model.series.map(({ key, name }) => ({ key, name })) : [],
    };
  }

  /** The index of the last value that is not a gap, or -1 */
  static #last(values: readonly (number | null)[]): number {
    return values.reduce<number>((last, value, index) => (value === null ? last : index), -1);
  }
}
