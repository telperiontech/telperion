/** The guides, in sidebar order. React-free: the sitemap reads it */
export const GUIDE_CATALOG = [
	{ id: 'concepts', title: 'Concepts', summary: 'Clients, hosts and paths: how a messenger request travels and is answered.' },
	{ id: 'requests', title: 'Requests and responses', summary: 'Eager requests, streams of responses, single responses and errors.' },
	{ id: 'events', title: 'Events', summary: 'One-way events with @Publish and @Subscribe: no reply, sent to everyone on the channel.' },
	{ id: 'iframe', title: 'Iframes', summary: 'Messaging between a window and its frames, with a live demo.' },
	{ id: 'worker', title: 'Web Workers', summary: 'Messaging between the main thread and a worker, with a live demo.' },
	{ id: 'broadcast', title: 'Broadcast Channel', summary: 'Messaging between the tabs, windows and frames of one origin.' },
	{ id: 'rtc', title: 'WebRTC', summary: 'Messaging between two peers over a negotiated RTCDataChannel.' },
	{ id: 'chrome', title: 'Chrome extensions', summary: 'Messaging between content scripts and the background of an extension.' },
	{ id: 'electron', title: 'Electron', summary: 'Messaging between a window’s page and the main process of an Electron app.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];
