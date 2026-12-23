/** One value per category; `null` is a gap (no mark) */
export type ChartValue = number | null;

/**
 * Reads the `values` attribute: numbers separated by spaces or commas, `-` (or an empty slot between commas)
 * for a gap. A token that is not a number is a gap too.
 */
export function parseValues(attribute: string | null): ChartValue[] {
  return (attribute ?? '')
    .trim()
    .split(/\s*,\s*|\s+/)
    .filter((token, index, tokens) => token !== '' || tokens.length > 1)
    .map(token => (token === '' || token === '-' ? null : Number(token)))
    .map(value => (value === null || Number.isFinite(value) ? value : null));
}

/** Writes the `values` attribute back from the property */
export function formatValues(values: readonly ChartValue[]): string {
  return values.map(value => (value === null ? '-' : String(value))).join(' ');
}
