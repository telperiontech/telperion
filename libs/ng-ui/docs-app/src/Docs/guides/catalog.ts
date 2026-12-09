/** The guides, in sidebar order. React-free: the sitemap reads the ids */
export const GUIDE_CATALOG = [
	{ id: 'getting-started', title: 'Getting started', summary: 'Install ng-ui next to ng-pack, let Tailwind v4 scan it, and give it your theme colours.' },
	{ id: 'fields', title: 'Fields', summary: 'tui-field: a label, a hint and the first error of its control, read from NgModel, with a live demo.' },
	{ id: 'checks-and-choices', title: 'Checkboxes and choices', summary: 'A single checkbox, a group of them as one list value, and a segmented choice of radios, with a live demo.' },
	{ id: 'forms', title: 'Forms in the template', summary: 'FieldModule and ng-pack’s form directives: valid submits, rows, resets, and a component that only receives values.' },
	{ id: 'pager', title: 'Paged lists', summary: 'tui-pager with a PagedQuery and fetcherSignal: a search, a page that starts over with it, and a live demo.' },
	{ id: 'theming', title: 'Theming', summary: 'The Tailwind theme colours ng-ui uses, the field background, a dark scheme and per-instance overrides.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];

export const GUIDE_IDS: readonly GuideId[] = GUIDE_CATALOG.map((guide) => guide.id);
