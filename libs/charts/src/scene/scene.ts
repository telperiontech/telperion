/**
 * The renderer-agnostic picture of a chart: plain, serialisable data in CSS pixels that both engines draw.
 * Marks carry the stable keys of their series and category, never a colour; text is never in it.
 */
export interface Scene {
  /** The plot, CSS px */
  readonly width: number;
  readonly height: number;
  /** Where the value axis runs: `vertical` for columns and lines (values along y), `horizontal` for bars */
  readonly orientation: SceneOrientation;
  /** The value axis: ticks at their positions (px along the value axis) */
  readonly ticks: readonly Tick[];
  /** The px position of 0 along the value axis */
  readonly baseline: number;
  /** One band per category along the category axis */
  readonly categories: readonly Band[];
  /** Gridlines at the ticks other than 0 */
  readonly grid: readonly Rule[];
  /** The zero line */
  readonly zero: Rule;
  /** In paint order */
  readonly marks: readonly Mark[];
  /** One entry per series when there are two or more; empty for one */
  readonly legend: readonly LegendEntry[];
}

/** Where the value axis runs */
export type SceneOrientation = 'vertical' | 'horizontal';

/** A tick of the value axis */
export interface Tick {
  readonly value: number;
  /** px along the value axis */
  readonly position: number;
  /** Compact text, e.g. `€10K` */
  readonly label: string;
}

/** A category's band along the category axis */
export interface Band {
  readonly key: string;
  readonly label: string;
  readonly longLabel: string;
  /** px along the category axis */
  readonly start: number;
  readonly size: number;
  readonly center: number;
  /** The band with its share of the padding: the category's hit target */
  readonly step: number;
  /** Whether its label is shown: labels are thinned so they never collide */
  readonly labelled: boolean;
}

/** A straight hairline */
export interface Rule {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** A legend entry */
export interface LegendEntry {
  readonly key: string;
  readonly name: string;
}

/** Which side of a bar is its data end, which gets the rounded corners; `none` in the middle of a stack */
export type BarEnd = 'top' | 'bottom' | 'left' | 'right' | 'none';

/** A line through the series' points: `x, y` pairs, `NaN` where a gap breaks it */
export interface LineMark {
  readonly type: 'line';
  readonly series: string;
  readonly points: readonly number[];
}

/** A line with a faint fill down to the zero line */
export interface AreaMark {
  readonly type: 'area';
  readonly series: string;
  readonly points: readonly number[];
  /** The px y of the zero line */
  readonly base: number;
}

/** A bar (or a stack segment) */
export interface BarMark {
  readonly type: 'bar';
  readonly series: string;
  readonly category: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly end: BarEnd;
}

/** A point marker: the last point of a line */
export interface DotMark {
  readonly type: 'dot';
  readonly series: string;
  readonly category: string;
  readonly x: number;
  readonly y: number;
}

export type Mark = LineMark | AreaMark | BarMark | DotMark;

/** The chart's size and the measures every form shares */
export interface SceneSize {
  readonly width: number;
  readonly height: number;
}

/** The mark rules of the dataviz guide, shared by every builder and both engines */
export class MarkRules {
  /** Bars are at most this wide */
  static readonly MAX_BAR = 24;
  /** The surface gap between neighbouring bars and stack segments */
  static readonly GAP = 2;
  /** The radius of a bar's data end */
  static readonly RADIUS = 4;
  /** Line width */
  static readonly LINE = 2;
  /** Dot radius (8px markers) */
  static readonly DOT = 4;
  /** The surface ring around dots */
  static readonly RING = 2;
  /** The fill opacity of an area */
  static readonly AREA_OPACITY = 0.16;
}
