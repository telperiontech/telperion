/** The guides, in sidebar order. React-free: the sitemap reads it */
export const GUIDE_CATALOG = [
	{ id: 'action-overlapping-starts', title: 'Action: overlapping starts', summary: 'Ignore, replace, queue, run in parallel, share or run once more: the six strategies side by side, with a live demo.' },
	{ id: 'action-following-state', title: 'Action: following the state', summary: 'Pending, inputs, value and error for everybody, the answer of one call, and what happens after a success.' },
	{ id: 'action-browser-and-server', title: 'Action: in a browser and on a server', summary: 'Owners that come and go, shared reports, periodic jobs, clean shutdowns, and the Angular and React layers.' },
	{ id: 'draft-unsaved', title: 'Draft: what is unsaved', summary: 'The saved and the working copy, field by field, and how a save makes text count as saved.' },
	{ id: 'draft-leaving', title: 'Draft: leaving', summary: 'Groups that save, wait and ask before a page, a panel or the browser tab is left.' },
	{ id: 'draft-keeping', title: 'Draft: keeping the text', summary: 'Stores that bring typed text back, conflicts with newer saved values, and what to know first.' },
	{ id: 'notices-model', title: 'Notices: what one is', summary: 'A model of your own or the one that is ready: time, sameness and what is read aloud, with a live demo.' },
	{ id: 'notices-list', title: 'Notices: the list', summary: 'What actions have to say, a full list, the same notice again, and how long a page is followed.' },
	{ id: 'notices-screen', title: 'Notices: on the screen', summary: 'Bars and counters, holding the time, and a list element for keyboard and screen readers.' },
	{ id: 'session-creating', title: 'Session: creating one', summary: 'Where the session comes from, its three states, whose it is, and several sessions side by side.' },
	{ id: 'session-code-sign-in', title: 'Session: signing in with a code', summary: 'PendingSignIns: a sign-in that ends with a code in the address, bound to the browser that began it.' },
	{ id: 'session-renewal', title: 'Session: renewal', summary: 'One renewal at a time, also across tabs, and the work that waits for it, with a live demo.' },
	{ id: 'session-sign-out', title: 'Session: sign-out and other ends', summary: 'Ending a session, hearing of it in every tab, and telling a sign-out from a refusal.' },
	{ id: 'session-facets', title: 'Session: extra facts', summary: 'Facets: a recent sign-in, a plan or acting for a customer, which come and go while the session stays.' },
	{ id: 'session-fetch', title: 'Session: with fetch', summary: 'sessionFetch adds the token, renews and sends again; and the same in Angular and React.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];
