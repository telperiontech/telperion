import type { ChartModel } from '../model/chart-model';
import { BandScene } from '../scene/band-scene';
import type { Scene, SceneSize } from '../scene/scene';
import { AxisChartElement } from '../chart/axis-chart-element';
import { define } from '../utils/define';

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A bar chart: horizontal bars per category from a zero baseline, for ranked lists; grouped or stacked.
     *
     * Its data are `<tpc-category>` and `<tpc-series>` children, or the `categories` and `series` properties,
     * which write those children.
     *
     * @element tpc-bars
     * @attr label - The accessible name of the chart
     * @attr currency - ISO 4217: values are money in its minor unit
     * @attr unit - An `Intl` unit for the values (`percent`, …)
     * @attr locale - BCP 47. Default: the nearest `lang`, else the browser's
     * @attr engine - `svg` (default) or `canvas`, painted in a worker. Read when the chart connects
     * @attr stacked - Stack the series instead of grouping them
     * @cssprop --tpc-plot-height - The plot's height
     * @cssprop --tpc-grid - Gridlines
     * @cssprop --tpc-baseline - The zero line
     * @cssprop --tpc-text - Tooltip values and the legend
     * @cssprop --tpc-text-secondary - Axis labels
     * @cssprop --tpc-surface - The gap between bars and the ring around dots
     * @cssprop --tpc-tooltip-surface - The tooltip's background
     * @cssprop --tpc-tooltip-border - The tooltip's border
     * @cssprop --tpc-tooltip-text - The tooltip's text
     */
    'tpc-bars': BarsElement;
  }
}

/** `<tpc-bars>`: A bar chart: horizontal bars per category from a zero baseline, for ranked lists; grouped or stacked. */
export class BarsElement extends AxisChartElement {
  protected override build(model: ChartModel, size: SceneSize): Scene {
    return BandScene.build(model, size, 'horizontal');
  }
}

define('tpc-bars', BarsElement);
