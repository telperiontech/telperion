/** The guides, in sidebar order. React-free: the sitemap reads the ids */
export const GUIDE_CATALOG = [
	{ id: 'observables', title: 'Observables in React', summary: 'useObservable and useSubscribe: RxJS streams as state and as effects, with a live demo.' },
	{ id: 'fetching', title: 'Fetching', summary: 'useFetch and useAutoFetch: URL parameters, queries, JSON bodies and aborts, with a live demo.' },
	{ id: 'auth-fetch', title: 'Auth fetch', summary: 'Bearer tokens and refreshing them once for every request that got a 401, with a live demo.' },
	{ id: 'storage', title: 'Reactive storage', summary: 'localStorage and sessionStorage keys as state, shared by every component of a provider, with a live demo.' },
	{ id: 'forms', title: 'Forms', summary: 'Form and Field on react-hook-form: rules by name, value callbacks and setting values from outside, with a live demo.' },
	{ id: 'small-hooks', title: 'Small hooks', summary: 'useConstant, usePrevious, useObjectMemo, useInterval, useDebouncedEffect and useUniqueId, with live demos.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];

export const GUIDE_IDS: readonly GuideId[] = GUIDE_CATALOG.map((guide) => guide.id);
