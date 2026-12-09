import { createBearerTokenGuard } from '@telperion/nest-pack/auth';
import { LAB_CONFIG, type LabConfig } from './lab-config';

/** Lets through only requests that carry the configured `METRICS_TOKEN` */
export const MetricsTokenGuard = createBearerTokenGuard<[LabConfig]>({
	inject: [LAB_CONFIG],
	token: (config) => config.METRICS_TOKEN,
});

/** `EXPORTS_TOKEN` is not configured: the route answers as if it did not exist */
export const ExportsTokenGuard = createBearerTokenGuard<[LabConfig]>({
	inject: [LAB_CONFIG],
	token: (config) => config.EXPORTS_TOKEN,
});
