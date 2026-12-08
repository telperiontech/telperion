/** The guides, in sidebar order. React-free: the sitemap reads the ids */
export const GUIDE_CATALOG = [
	{ id: 'fetching', title: 'Fetching', summary: 'fetcherSignal: a request as a signal, sent again when its URL parameters, query or body change, with a live demo.' },
	{ id: 'actions', title: 'Actions', summary: 'actionSignal: mutations with pending, error and result state, no double submits, and reloads after success.' },
	{ id: 'forms', title: 'Template-driven forms', summary: 'Valid submits, live values, resets, checkbox lists and rows, with the form logic in the template.' },
	{ id: 'api', title: 'API services and tokens', summary: 'provideApi: @@service/path URLs, the bearer token and one shared refresh, for HttpClient and SSE streams.' },
	{ id: 'storage', title: 'Storage signals', summary: 'localStorage, sessionStorage and cookie keys as writable signals that every component sees change, with a live demo.' },
	{ id: 'templates', title: 'Templates', summary: 'Pipes for maps and objects, element size, unless, event modifiers, host events and signal conversions.' },
	{ id: 'media-frames', title: 'Media and frames', summary: 'Camera and microphone tracks and the device list as signals, and iframes sized to the page inside them, with live demos.' },
	{ id: 'app-config', title: 'Runtime config and SEO', summary: 'The deployed environment.json as signals, and head tags that follow the active route.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];

export const GUIDE_IDS: readonly GuideId[] = GUIDE_CATALOG.map((guide) => guide.id);
