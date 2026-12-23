import type { ChartModel } from '../model/chart-model';
import { LineScene } from '../scene/line-scene';
import type { Scene, SceneSize } from '../scene/scene';
import { AxisChartElement } from '../chart/axis-chart-element';
import { define } from '../utils/define';

declare global {
  interface HTMLElementTagNameMap {
    /**
     * A line chart: one 2px line per series through the categories, the last point marked.
     *
     * Its data are `<tpc-category>` and `<tpc-series>` children, or the `categories` and `series` properties,
     * which write those children.
     *
     * @element tpc-line
     * @attr label - The accessible name of the chart
     * @attr currency - ISO 4217: values are money in its minor unit
     * @attr unit - An `Intl` unit for the values (`percent`, …)
     * @attr locale - BCP 47. Default: the nearest `lang`, else the browser's
     * @attr engine - `svg` (default) or `canvas`, painted in a worker. Read when the chart connects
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
    'tpc-line': LineElement;
  }
}

/** `<tpc-line>`: A line chart: one 2px line per series through the categories, the last point marked. */
export class LineElement extends AxisChartElement {
  protected override crosshair = true;

  protected override build(model: ChartModel, size: SceneSize): Scene {
    return LineScene.build(model, size, false);
  }
}

define('tpc-line', LineElement);
