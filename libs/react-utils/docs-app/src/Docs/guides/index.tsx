import type { ReactNode } from 'react';
import { GuideArticle, type ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import actions from './content/actions.md';
import authFetch from './content/auth-fetch.md';
import fetching from './content/fetching.md';
import forms from './content/forms.md';
import notices from './content/notices.md';
import observables from './content/observables.md';
import smallHooks from './content/small-hooks.md';
import storage from './content/storage.md';

const CONTENT: Record<GuideId, { source: string; demos: Record<string, ReactNode> }> = {
	actions: { source: actions, demos: { action: <LiveDemo demo="action" /> } },
	notices: { source: notices, demos: {} },
	observables: { source: observables, demos: { observable: <LiveDemo demo="observable" /> } },
	fetching: { source: fetching, demos: { fetch: <LiveDemo demo="fetch" /> } },
	'auth-fetch': { source: authFetch, demos: { auth: <LiveDemo demo="auth" /> } },
	storage: { source: storage, demos: { storage: <LiveDemo demo="storage" /> } },
	forms: { source: forms, demos: { form: <LiveDemo demo="form" /> } },
	'small-hooks': {
		source: smallHooks,
		demos: { previous: <LiveDemo demo="previous" />, interval: <LiveDemo demo="interval" />, debounce: <LiveDemo demo="debounce" /> },
	},
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG } from './catalog';
