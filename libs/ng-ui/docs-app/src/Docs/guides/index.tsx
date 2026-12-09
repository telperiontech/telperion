import type { ReactNode } from 'react';
import type { ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import checksAndChoices from './content/checks-and-choices.md';
import fields from './content/fields.md';
import forms from './content/forms.md';
import gettingStarted from './content/getting-started.md';
import pager from './content/pager.md';
import theming from './content/theming.md';
import { GuideArticle } from './GuideArticle';

/** Each guide's markdown, and the live demos its `<!-- demo: <name> -->` markers place */
const CONTENT: Record<GuideId, { source: string; demos: Record<string, ReactNode> }> = {
	'getting-started': { source: gettingStarted, demos: {} },
	fields: { source: fields, demos: { fields: <LiveDemo demo="fields" /> } },
	'checks-and-choices': { source: checksAndChoices, demos: { checks: <LiveDemo demo="checks" /> } },
	forms: { source: forms, demos: { form: <LiveDemo demo="form" /> } },
	pager: { source: pager, demos: { pager: <LiveDemo demo="pager" /> } },
	theming: { source: theming, demos: {} },
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG, GUIDE_IDS } from './catalog';
