import type { ReactNode } from 'react';
import { GuideArticle, type ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import actionBrowserAndServer from './content/action-browser-and-server.md';
import actionFollowingState from './content/action-following-state.md';
import actionOverlappingStarts from './content/action-overlapping-starts.md';
import draftKeeping from './content/draft-keeping.md';
import draftLeaving from './content/draft-leaving.md';
import draftUnsaved from './content/draft-unsaved.md';
import noticesList from './content/notices-list.md';
import noticesModel from './content/notices-model.md';
import noticesScreen from './content/notices-screen.md';
import sessionCodeSignIn from './content/session-code-sign-in.md';
import sessionCreating from './content/session-creating.md';
import sessionFacets from './content/session-facets.md';
import sessionFetch from './content/session-fetch.md';
import sessionRenewal from './content/session-renewal.md';
import sessionSignOut from './content/session-sign-out.md';

const CONTENT: Record<GuideId, { source: string; demos?: Record<string, ReactNode> }> = {
	'action-overlapping-starts': { source: actionOverlappingStarts, demos: { strategies: <LiveDemo demo="strategies" /> } },
	'action-following-state': { source: actionFollowingState },
	'action-browser-and-server': { source: actionBrowserAndServer },
	'draft-unsaved': { source: draftUnsaved },
	'draft-leaving': { source: draftLeaving },
	'draft-keeping': { source: draftKeeping },
	'notices-model': { source: noticesModel, demos: { notices: <LiveDemo demo="notices" /> } },
	'notices-list': { source: noticesList },
	'notices-screen': { source: noticesScreen },
	'session-creating': { source: sessionCreating },
	'session-code-sign-in': { source: sessionCodeSignIn },
	'session-renewal': { source: sessionRenewal, demos: { renewal: <LiveDemo demo="renewal" /> } },
	'session-sign-out': { source: sessionSignOut },
	'session-facets': { source: sessionFacets },
	'session-fetch': { source: sessionFetch },
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG } from './catalog';
