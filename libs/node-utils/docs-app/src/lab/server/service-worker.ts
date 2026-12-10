import { LabFetchServer, type LabFetchAppStart } from '@osw/lab/server';
import type { DemoName } from '../../demos';
import { EnvDemo } from './env/env-demo';
import { MetricsDemo } from './metrics/metrics-demo';
import { SitemapDemo } from './sitemap/sitemap-demo';
import { SqlDemo } from './sql/sql-demo';

/**
 * The lab's Service Worker: a small fetch app per demo under `api/<demo>/`, each answering from
 * routes that call node-utils unchanged, so the guides run it on a static site
 */
new LabFetchServer({
	env: LabFetchServer.routes(EnvDemo.routes),
	metrics: LabFetchServer.routes(MetricsDemo.routes),
	sitemap: LabFetchServer.routes(SitemapDemo.routes),
	sql: LabFetchServer.routes(SqlDemo.routes),
} satisfies Record<DemoName, LabFetchAppStart>).serve();
