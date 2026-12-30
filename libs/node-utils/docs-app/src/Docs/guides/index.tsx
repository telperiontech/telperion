import type { ReactNode } from 'react';
import { GuideArticle, type ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import encryption from './content/encryption.md';
import environment from './content/environment.md';
import licenseKeys from './content/license-keys.md';
import mail from './content/mail.md';
import markdown from './content/markdown.md';
import metrics from './content/metrics.md';
import network from './content/network.md';
import oidc from './content/oidc.md';
import passwords from './content/passwords.md';
import postgres from './content/postgres.md';
import processes from './content/processes.md';
import redis from './content/redis.md';
import sitemaps from './content/sitemaps.md';
import testing from './content/testing.md';
import webhooks from './content/webhooks.md';

/** Each guide's markdown, and the live demos its `<!-- demo: <name> -->` markers place */
const CONTENT: Record<GuideId, { source: string; demos?: Record<string, ReactNode> }> = {
	environment: { source: environment, demos: { env: <LiveDemo demo="env" /> } },
	passwords: { source: passwords },
	encryption: { source: encryption },
	webhooks: { source: webhooks },
	'license-keys': { source: licenseKeys },
	postgres: { source: postgres, demos: { sql: <LiveDemo demo="sql" /> } },
	redis: { source: redis },
	network: { source: network },
	oidc: { source: oidc },
	sitemaps: { source: sitemaps, demos: { sitemap: <LiveDemo demo="sitemap" /> } },
	markdown: { source: markdown },
	mail: { source: mail },
	metrics: { source: metrics, demos: { metrics: <LiveDemo demo="metrics" /> } },
	processes: { source: processes },
	testing: { source: testing },
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG } from './catalog';
