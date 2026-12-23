import type { ChartModel } from '../model/chart-model';
import { SceneAxes } from './axes';
import { type BarEnd, type BarMark, MarkRules, type Scene, type SceneOrientation, type SceneSize } from './scene';

/** A bar in axis terms: along the category axis (`c`) and the value axis (`v`), px */
interface AxisBar {
  readonly series: string;
  readonly category: string;
  readonly c: number;
  readonly cSize: number;
  readonly from: number;
  readonly to: number;
  /** Whether it ends the bar (or the stack) away from zero, so it gets the rounded data end */
  readonly outer: boolean;
}

/**
 * The scenes of `<tpc-columns>` (vertical) and `<tpc-bars>` (horizontal): grouped or stacked bars from a zero
 * baseline, at most 24px wide, with a 2px gap between neighbours and a rounded data end
 */
export class BandScene {
  /** Builds the scene of a column (`vertical`) or bar (`horizontal`) chart */
  static build(model: ChartModel, { width, height }: SceneSize, orientation: SceneOrientation): Scene {
    const extent = model.stacked ? BandScene.#stackExtent(model) : SceneAxes.extent(model.series.flatMap(({ values }) => values));
    const axes = SceneAxes.build(model, extent, width, height, orientation);
    const bars = model.stacked ? BandScene.#stacked(model, axes.categories, axes.value) : BandScene.#grouped(model, axes.categories, axes.value);

    return {
      width,
      height,
      orientation,
      ticks: axes.ticks,
      baseline: axes.baseline,
      categories: axes.categories,
      grid: axes.grid,
      zero: axes.zero,
      marks: bars.map(bar => BandScene.#mark(bar, orientation)),
      legend: model.series.length > 1 ? model.series.map(({ key, name }) => ({ key, name })) : [],
    };
  }

  /** Side by side within each band, the group centred */
  static #grouped(model: ChartModel, bands: Scene['categories'], value: (value: number) => number): AxisBar[] {
    const count = Math.max(1, model.series.length);

    return bands.flatMap((band, index) => {
      const size = Math.max(1, Math.min(MarkRules.MAX_BAR, (band.size - MarkRules.GAP * (count - 1)) / count));
      const group = size * count + MarkRules.GAP * (count - 1);
      const start = band.start + (band.size - group) / 2;

      return model.series.flatMap(({ key, values }, position) =>
        BandScene.#present(values[index] ?? null).map(amount => ({
          series: key,
          category: band.key,
          c: start + position * (size + MarkRules.GAP),
          cSize: size,
          from: value(0),
          to: value(amount),
          outer: true,
        })),
      );
    });
  }

  /** One stack per band: positives up from zero, negatives down, a 2px gap between segments */
  static #stacked(model: ChartModel, bands: Scene['categories'], value: (value: number) => number): AxisBar[] {
    return bands.flatMap((band, index) => {
      const size = Math.max(1, Math.min(MarkRules.MAX_BAR, band.size));
      const c = band.start + (band.size - size) / 2;
      const amounts = model.series.map(({ key, values }) => ({ key, amount: values[index] ?? null }));

      return [1, -1].flatMap(sign => {
        const side = amounts.filter(({ amount }) => amount !== null && amount !== 0 && Math.sign(amount) === sign) as { key: string; amount: number }[];
        const ends = side.reduce<number[]>((sums, { amount }) => [...sums, (sums[sums.length - 1] ?? 0) + amount], []);

        return side.map(({ key }, position) => ({
          series: key,
          category: band.key,
          c,
          cSize: size,
          from: BandScene.#gapped(value(position === 0 ? 0 : ends[position - 1] ?? 0), value(ends[position] ?? 0), position > 0),
          to: value(ends[position] ?? 0),
          outer: position === side.length - 1,
        }));
      });
    });
  }

  /** A segment's inner end, moved 2px away from the segment below it, but never past its outer end */
  static #gapped(from: number, to: number, gapped: boolean): number {
    const direction = Math.sign(to - from);
    const moved = from + direction * (gapped ? MarkRules.GAP : 0);

    return Math.abs(to - from) <= MarkRules.GAP && gapped ? to : moved;
  }

  /** The lowest and highest stack sums */
  static #stackExtent(model: ChartModel): [number, number] {
    const sums = model.categories.map((_, index) => model.series.map(({ values }) => values[index] ?? 0));

    return [Math.min(0, ...sums.map(column => column.filter(value => value < 0).reduce((a, b) => a + b, 0))), Math.max(0, ...sums.map(column => column.filter(value => value > 0).reduce((a, b) => a + b, 0)))];
  }

  /** A value as a list of zero or one, so gaps drop out of the flatMap */
  static #present(value: number | null): number[] {
    return value === null ? [] : [value];
  }

  /** An axis bar in x/y for the orientation, with its data end */
  static #mark({ series, category, c, cSize, from, to, outer }: AxisBar, orientation: SceneOrientation): BarMark {
    const [low, high] = [Math.min(from, to), Math.max(from, to)];
    const ends: Readonly<Record<SceneOrientation, readonly [BarEnd, BarEnd]>> = { vertical: ['top', 'bottom'], horizontal: ['right', 'left'] };
    // Vertical px grow downwards, so a value above zero has `to` above `from`
    const away = { vertical: to <= from, horizontal: to >= from }[orientation];
    const end = outer ? ends[orientation][away ? 0 : 1] : 'none';
    const geometry = {
      vertical: { x: c, y: low, width: cSize, height: high - low },
      horizontal: { x: low, y: c, width: high - low, height: cSize },
    }[orientation];

    return { type: 'bar', series, category, ...geometry, end };
  }
}
