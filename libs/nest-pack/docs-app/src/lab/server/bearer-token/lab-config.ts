/** The demo app's config, standing in for `ConfigService`: the metrics token is set, the exports token is not */
export const LAB_CONFIG = 'LAB_CONFIG';

export type LabConfig = Record<'METRICS_TOKEN' | 'EXPORTS_TOKEN', string | undefined>;

export const labConfig: LabConfig = { METRICS_TOKEN: 'lab-metrics-token', EXPORTS_TOKEN: undefined };
