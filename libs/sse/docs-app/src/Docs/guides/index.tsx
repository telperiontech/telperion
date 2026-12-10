import type { ReactNode } from 'react';
import { GuideArticle, type ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import angular from './content/angular.md';
import errors from './content/errors.md';
import interceptors from './content/interceptors.md';
import parser from './content/parser.md';
import reconnection from './content/reconnection.md';
import server from './content/server.md';
import streams from './content/streams.md';

const CONTENT: Record<GuideId, { source: string; demos?: Record<string, ReactNode> }> = {
	streams: { source: streams, demos: { streams: <LiveDemo scenarios={['ticker', 'post']} /> } },
	reconnection: { source: reconnection, demos: { reconnection: <LiveDemo scenarios={['resume', 'drop', 'retry', 'unavailable']} /> } },
	interceptors: { source: interceptors, demos: { interceptors: <LiveDemo scenarios={['auth']} /> } },
	errors: { source: errors },
	parser: { source: parser },
	server: { source: server },
	angular: { source: angular },
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG, GUIDE_IDS } from './catalog';
