import { scaleBand, scaleLinear, type ScaleLinear } from 'd3-scale';

import type { ChartModel } from '../model/chart-model';
import type { Band, Rule, SceneOrientation, Tick } from './scene';

/** The value axis and the category axis of a scene, in px */
export interface Axes {
  readonly value: ScaleLinear<number, number>;
  readonly ticks: readonly Tick[];
  readonly baseline: number;
  readonly categories: readonly Band[];
  readonly grid: readonly Rule[];
  readonly zero: Rule;
}

/** Builds the axes every axis form shares */
export class SceneAxes {
  /** Category labels closer than this (px, along the axis) are thinned */
  static readonly LABEL_SPACING: Readonly<Record<SceneOrientation, number>> = Object.freeze({ vertical: 48, horizontal: 18 });

  /** About this many ticks on the value axis */
  static readonly TICKS = 4;

  /**
   * The axes for `extent` (the lowest and highest value drawn, in major units), in a `width` × `height` plot:
   * one value axis that always includes 0 and ends on round numbers (whole ones when every value is whole),
   * and one band per category
   */
  static build(model: ChartModel, extent: readonly [number, number], width: number, height: number, orientation: SceneOrientation): Axes {
    const [low, high] = [Math.min(0, extent[0]), Math.max(0, extent[1])];
    const lengths = { vertical: { value: [height, 0], category: width }, horizontal: { value: [0, width], category: height } }[orientation];
    const value = scaleLinear()
      .domain(low === high ? [0, 1] : [low, high])
      .range(lengths.value)
      .nice(SceneAxes.TICKS);
    const band = scaleBand()
      .domain(model.categories.map(({ key }) => key))
      .range([0, lengths.category])
      .paddingInner(0.25)
      .paddingOuter(0.125);
    const step = Math.max(1, Math.ceil(SceneAxes.LABEL_SPACING[orientation] / Math.max(1, band.step())));
    const baseline = value(0);
    const rule = SceneAxes.#rule(orientation, width, height);
    const ticks = value.ticks(SceneAxes.TICKS).filter(tick => !model.whole || Number.isInteger(tick));

    return {
      value,
      ticks: ticks.map(tick => ({ value: tick, position: value(tick), label: model.format.compact(tick) })),
      baseline,
      categories: model.categories.map(({ key, label, longLabel }, index) => {
        const start = band(key) ?? 0;

        return { key, label, longLabel, start, size: band.bandwidth(), center: start + band.bandwidth() / 2, step: band.step(), labelled: index % step === 0 };
      }),
      grid: ticks.filter(tick => tick !== 0).map(tick => rule(value(tick))),
      zero: rule(baseline),
    };
  }

  /** The lowest and highest single value, gaps left out */
  static extent(values: readonly (number | null)[]): [number, number] {
    const numbers = values.filter((value): value is number => value !== null);

    return [Math.min(0, ...numbers), Math.max(0, ...numbers)];
  }

  /** A hairline across the plot at a position along the value axis */
  static #rule(orientation: SceneOrientation, width: number, height: number): (position: number) => Rule {
    return {
      vertical: (position: number) => ({ x1: 0, y1: position, x2: width, y2: position }),
      horizontal: (position: number) => ({ x1: position, y1: 0, x2: position, y2: height }),
    }[orientation];
  }
}
