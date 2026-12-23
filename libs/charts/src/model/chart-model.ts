import type { ChartValue } from '../data/values';
import { ValueFormat, type ValueFormatOptions } from './value-format';

/** A category as the scene sees it */
export interface ModelCategory {
  readonly key: string;
  readonly label: string;
  readonly longLabel: string;
}

/** A series as the scene sees it: values in major units, one per category (`null` a gap) */
export interface ModelSeries {
  readonly key: string;
  readonly name: string;
  readonly values: readonly ChartValue[];
}

/** What a chart's children and attributes say, before any size: the input of every scene builder */
export interface ChartModel {
  readonly categories: readonly ModelCategory[];
  readonly series: readonly ModelSeries[];
  readonly format: ValueFormat;
  readonly stacked: boolean;
}

/** The raw inputs of {@link ChartModel.from}: what the children and attributes hold */
export interface ChartInputs extends ValueFormatOptions {
  readonly categories: readonly ModelCategory[];
  readonly series: readonly { readonly key: string; readonly name: string; readonly values: readonly ChartValue[] }[];
  readonly stacked?: boolean;
}

/** Builds the model from the raw inputs */
export class ChartModels {
  /** The model: values in major units, padded or cut to one per category, at most eight series */
  static from({ categories, series, stacked = false, ...format }: ChartInputs): ChartModel {
    const values = new ValueFormat(format);

    return {
      categories,
      series: series.slice(0, ChartModels.MAX_SERIES).map(({ key, name, values: raw }) => ({
        key,
        name,
        values: categories.map((_, index) => ChartModels.#major(raw[index] ?? null, values)),
      })),
      format: values,
      stacked,
    };
  }

  /** More series are never drawn in a cycled or generated colour: fold them into "Other" */
  static readonly MAX_SERIES = 8;

  /** "February 2026: Invoiced €10,100.00, Paid €900.00": what the focus target of a category says */
  static describe(model: ChartModel, index: number): string {
    const category = model.categories[index];
    const values = model.series.map(({ name, values }) => `${name} ${ChartModels.#text(model, values[index] ?? null)}`);

    return `${category?.longLabel ?? ''}: ${values.join(', ')}`;
  }

  /** A value in full, or a dash for a gap */
  static text(model: ChartModel, value: ChartValue): string {
    return ChartModels.#text(model, value);
  }

  static #text(model: ChartModel, value: ChartValue): string {
    return value === null ? '–' : model.format.full(value);
  }

  static #major(value: ChartValue, format: ValueFormat): ChartValue {
    return value === null || !Number.isFinite(value) ? null : format.major(value);
  }
}
