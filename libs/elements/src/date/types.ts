/** `Intl.DateTimeFormat` style used by the preset formats (`short`, `medium`, `long`, `full`). */
export type DateStyle = "short" | "medium" | "long" | "full";

/** Per-part override for presets: a style, or `none` to omit that part. */
export type DateStyleOverride = DateStyle | "none";

/** `detail` of the `tp-date-invalid` event. */
export interface DateInvalidEventDetail {
  /** The input that could not be parsed. */
  input: string;
}
