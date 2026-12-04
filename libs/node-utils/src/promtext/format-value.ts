/**
 * Writes a sample value as Prometheus reads it: `+Inf`, `-Inf` and `NaN` for the special values,
 * the shortest round-tripping decimal otherwise
 *
 * @param value The sample value
 */
export function formatValue(value: number): string {
  return Number.isNaN(value) ? 'NaN' : value === Infinity ? '+Inf' : value === -Infinity ? '-Inf' : String(value);
}
