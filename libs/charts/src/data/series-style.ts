/**
 * How one series looks, as CSS custom properties on its `<tpc-series>`. Each key is the custom property without
 * its `--tpc-series-` prefix, in camelCase like `dataset`: `color` ↔ `--tpc-series-color`.
 */
export interface TpcSeriesStyle {
  /** The series' colour: any CSS colour, `var(…)` and `light-dark(…)` included */
  color?: string;
}

/** The custom properties of {@link TpcSeriesStyle}, by key */
export class SeriesStyle {
  /** Every key of {@link TpcSeriesStyle}: the properties the API writes and reads back */
  static readonly KEYS: readonly (keyof TpcSeriesStyle)[] = Object.freeze(['color']);

  /** `borderColor` → `--tpc-series-border-color` */
  static property(key: string): `--tpc-series-${string}` {
    return `--tpc-series-${key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;
  }

  /** Writes `style` inline on `element`: the keys it has are set, the others removed */
  static write(element: HTMLElement, style: TpcSeriesStyle = {}): void {
    SeriesStyle.KEYS.forEach(key => {
      const value = style[key];

      return value === undefined ? element.style.removeProperty(SeriesStyle.property(key)) : element.style.setProperty(SeriesStyle.property(key), value);
    });
  }

  /** Reads back the inline values `write` set; values from stylesheets are not in it */
  static read(element: HTMLElement): TpcSeriesStyle {
    return Object.fromEntries(
      SeriesStyle.KEYS.map(key => [key, element.style.getPropertyValue(SeriesStyle.property(key)).trim()] as const).filter(([, value]) => value !== ''),
    );
  }
}
