/** The resolved colours an engine paints a scene with: one per series key, and the chart's chrome */
export interface SceneColors {
  /** By series key, e.g. `oklab(…)` */
  readonly series: Readonly<Record<string, string>>;
  /** Gridlines */
  readonly grid: string;
  /** The zero line */
  readonly zero: string;
  /** The chart's background: the gap between bars and the ring around dots */
  readonly surface: string;
}
