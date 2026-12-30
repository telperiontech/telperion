import type { ReactNode } from 'react';
import { GuideArticle, type ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import actions from './content/actions.md';
import analytics from './content/analytics.md';
import api from './content/api.md';
import appConfig from './content/app-config.md';
import dialogs from './content/dialogs.md';
import fetching from './content/fetching.md';
import forms from './content/forms.md';
import mediaFrames from './content/media-frames.md';
import microFrontends from './content/micro-frontends.md';
import notices from './content/notices.md';
import pagedLists from './content/paged-lists.md';
import routing from './content/routing.md';
import session from './content/session.md';
import storage from './content/storage.md';
import templates from './content/templates.md';
import unsavedChanges from './content/unsaved-changes.md';
import viewTransitions from './content/view-transitions.md';

/** Each guide's markdown, and the live demos its `<!-- demo: <name> -->` markers place */
const CONTENT: Record<GuideId, { source: string; demos: Record<string, ReactNode> }> = {
	fetching: { source: fetching, demos: { fetch: <LiveDemo demo="fetch" /> } },
	'paged-lists': { source: pagedLists, demos: {} },
	actions: { source: actions, demos: {} },
	dialogs: { source: dialogs, demos: { dialog: <LiveDemo demo="dialog" /> } },
	forms: { source: forms, demos: { forms: <LiveDemo demo="forms" /> } },
	'unsaved-changes': { source: unsavedChanges, demos: {} },
	notices: { source: notices, demos: {} },
	api: { source: api, demos: { http: <LiveDemo demo="http" />, sse: <LiveDemo demo="sse" /> } },
	session: { source: session, demos: {} },
	storage: { source: storage, demos: { storage: <LiveDemo demo="storage" /> } },
	routing: { source: routing, demos: {} },
	'view-transitions': { source: viewTransitions, demos: { 'view-transition': <LiveDemo demo="view-transition" /> } },
	templates: { source: templates, demos: { templates: <LiveDemo demo="templates" /> } },
	'media-frames': { source: mediaFrames, demos: { media: <LiveDemo demo="media" />, iframe: <LiveDemo demo="iframe" /> } },
	'app-config': { source: appConfig, demos: {} },
	analytics: { source: analytics, demos: {} },
	'micro-frontends': { source: microFrontends, demos: {} },
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG } from './catalog';
