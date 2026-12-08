import type { ReactNode } from 'react';
import type { ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import actions from './content/actions.md';
import api from './content/api.md';
import appConfig from './content/app-config.md';
import fetching from './content/fetching.md';
import forms from './content/forms.md';
import mediaFrames from './content/media-frames.md';
import storage from './content/storage.md';
import templates from './content/templates.md';
import { GuideArticle } from './GuideArticle';

/** Each guide's markdown, and the live demos its `<!-- demo: <name> -->` markers place */
const CONTENT: Record<GuideId, { source: string; demos: Record<string, ReactNode> }> = {
	fetching: { source: fetching, demos: { fetch: <LiveDemo demo="fetch" /> } },
	actions: { source: actions, demos: {} },
	forms: { source: forms, demos: { forms: <LiveDemo demo="forms" /> } },
	api: { source: api, demos: { http: <LiveDemo demo="http" />, sse: <LiveDemo demo="sse" /> } },
	storage: { source: storage, demos: { storage: <LiveDemo demo="storage" /> } },
	templates: { source: templates, demos: { templates: <LiveDemo demo="templates" /> } },
	'media-frames': { source: mediaFrames, demos: { media: <LiveDemo demo="media" />, iframe: <LiveDemo demo="iframe" /> } },
	'app-config': { source: appConfig, demos: {} },
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG, GUIDE_IDS } from './catalog';
