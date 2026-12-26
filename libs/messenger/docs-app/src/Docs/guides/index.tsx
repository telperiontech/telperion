import type { ReactNode } from 'react';
import { GuideArticle, type ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import broadcast from './content/broadcast.md';
import chrome from './content/chrome.md';
import concepts from './content/concepts.md';
import electron from './content/electron.md';
import events from './content/events.md';
import iframe from './content/iframe.md';
import requests from './content/requests.md';
import rtc from './content/rtc.md';
import worker from './content/worker.md';

const CONTENT: Record<GuideId, { source: string; demos?: Record<string, ReactNode> }> = {
	concepts: { source: concepts },
	requests: { source: requests },
	events: { source: events },
	iframe: { source: iframe, demos: { iframe: <LiveDemo demo="iframe" /> } },
	worker: { source: worker, demos: { worker: <LiveDemo demo="worker" /> } },
	broadcast: { source: broadcast },
	rtc: { source: rtc },
	chrome: { source: chrome },
	electron: { source: electron },
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG } from './catalog';
