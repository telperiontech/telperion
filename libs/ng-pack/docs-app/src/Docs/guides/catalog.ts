/** The guides, in sidebar order. React-free: the sitemap reads it */
export const GUIDE_CATALOG = [
	{ id: 'fetching', title: 'Fetching', summary: 'fetcherSignal: a request as a signal, sent again when its URL parameters, query or body change, with a live demo.' },
	{ id: 'paged-lists', title: 'Paged lists', summary: 'PagedQuery: a debounced search, filters and the page of a list as one query, starting over at page 1 when they change.' },
	{ id: 'actions', title: 'Actions', summary: 'actionSignal: mutations with pending, error and result state, no double submits, and reloads after success.' },
	{ id: 'dialogs', title: 'Dialogs', summary: 'dialogSignal and [tngDialog]: what a dialog is about as a signal, closed by a success and kept open by a failure, with a live demo.' },
	{ id: 'forms', title: 'Template-driven forms', summary: 'Valid submits, live values, resets, checkbox lists and rows, with the form logic in the template.' },
	{ id: 'unsaved-changes', title: 'Unsaved changes', summary: '[tngDraft] and Drafts.guard: forms that know what is not saved, ask before it is lost, and can bring it back.' },
	{ id: 'notices', title: 'Notices', summary: 'noticesSignal, noticesOf and [tngNotices]: toasts that come from actions, wait while somebody reads them, and have your design.' },
	{ id: 'api', title: 'API services and tokens', summary: 'provideApi: @@service/path URLs, the bearer token and one shared refresh, for HttpClient and SSE streams.' },
	{ id: 'session', title: 'Sign-in and session', summary: 'A session as a signal, route guards that wait until it is known, a safe way back after sign-in, and an interceptor that renews it.' },
	{ id: 'storage', title: 'Storage signals', summary: 'localStorage, sessionStorage and cookie keys as writable signals that every component sees change, with a live demo.' },
	{ id: 'routing', title: 'Routing', summary: 'Route and query parameters as signals, the route pattern, and routers in memory or below a base path.' },
	{ id: 'view-transitions', title: 'View transitions', summary: 'viewTransitionSignal: signal writes that animate once Angular has rendered them, and transition types by route, with a live demo.' },
	{ id: 'templates', title: 'Templates', summary: 'Pipes for maps and objects, element size, unless, event modifiers, host events and signal conversions.' },
	{ id: 'media-frames', title: 'Media and frames', summary: 'Camera and microphone tracks and the device list as signals, and iframes sized to the page inside them, with live demos.' },
	{ id: 'app-config', title: 'Runtime config and SEO', summary: 'The deployed environment.json as signals, and head tags that follow the active route.' },
	{ id: 'analytics', title: 'Analytics and consent', summary: 'provideAnalytics: providers that load only after consent, page views without ids, and typed events.' },
	{ id: 'micro-frontends', title: 'Micro frontends', summary: 'createNgMfe and <tng-mfe-outlet>: an Angular app as a remote, and remotes of any framework in an Angular template.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];
