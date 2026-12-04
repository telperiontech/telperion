/**
 * Error correction level of `<tp-qr>`: how much of the symbol may be damaged
 * or covered and still scan. `L` ~7%, `M` ~15%, `Q` ~25%, `H` ~30%. Higher
 * levels hold less data and draw more modules.
 */
export type QrErrorCorrection = "L" | "M" | "Q" | "H";

/** `detail` of the `error` event of `<tp-qr>`. */
export interface QrErrorEventDetail {
  /** Why nothing was drawn, e.g. the value is too long for the error correction level. */
  error: string;
}
