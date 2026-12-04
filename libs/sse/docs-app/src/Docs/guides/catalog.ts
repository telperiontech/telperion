/** The guides, in sidebar order. React-free: the sitemap reads the ids */
export const GUIDE_CATALOG = [
	{ id: 'streams', title: 'Streams and connections', summary: 'Cold streams, events() and connect(), for await, and a live demo of open and POSTed streams.' },
	{ id: 'reconnection', title: 'Reconnection and resume', summary: 'Last-Event-ID, the retry field, backoff and when to give up, with a live demo.' },
	{ id: 'interceptors', title: 'Interceptors', summary: 'Change every connection attempt: a fresh token on each reconnection, with a live demo.' },
	{ id: 'errors', title: 'Errors', summary: 'Refused responses, broken connections and how a stream ends.' },
	{ id: 'parser', title: 'Parser', summary: 'The text/event-stream parser as an RxJS operator, on its own.' },
	{ id: 'server', title: 'Writing a server', summary: 'The event stream format, and @telperion/sse/server to write it as a streamed Response.' },
	{ id: 'angular', title: 'Angular', summary: 'The same client through Angular DI, with interceptors that can inject().' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];

export const GUIDE_IDS: readonly GuideId[] = GUIDE_CATALOG.map((guide) => guide.id);
