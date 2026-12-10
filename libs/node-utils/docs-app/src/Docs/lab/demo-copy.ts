import type { FetchDemoCopy } from '@osw/lab/page';
import type { DemoName } from '../../demos';
import { ENV_COPY } from './copy/env';
import { METRICS_COPY } from './copy/metrics';
import { SITEMAP_COPY } from './copy/sitemap';
import { SQL_COPY } from './copy/sql';

export const DEMO_COPY: Record<DemoName, FetchDemoCopy> = {
	env: ENV_COPY,
	metrics: METRICS_COPY,
	sitemap: SITEMAP_COPY,
	sql: SQL_COPY,
};
