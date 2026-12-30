/** The guides, in sidebar order. React-free: the sitemap reads it */
export const GUIDE_CATALOG = [
	{ id: 'remote', title: 'Writing a remote', summary: 'One function that starts an app in an element and returns what stops it, in any framework.' },
	{ id: 'shell', title: 'Mounting from a shell', summary: 'mountMfe as a stream: subscribe to mount, unsubscribe to take down, switchMap to change remotes, with a live demo.' },
	{ id: 'address', title: 'One address bar', summary: 'Shell and remotes share the address: only the shell writes it. With routers, plain links, titles and unsaved work.' },
	{ id: 'styles', title: 'Styles, theme and language', summary: 'Stylesheets that come and go with their remote, scoped to it, in the theme and language of the page around it.' },
	{ id: 'versions', title: 'Versions of the contract', summary: 'Change what the shell offers while remotes are deployed on their own, and move from version 1 of this library.' },
	{ id: 'loaders', title: 'Loaders', summary: 'Native Federation, Module Federation or a plain import(): the shell passes the function that loads the module.' },
	{ id: 'states', title: 'Loading and errors', summary: 'Render loading, ready and error, retry a remote, report what failed, and test a remote without its shell.' },
	{ id: 'angular', title: 'Angular', summary: 'Angular apps as remotes, and an outlet for remotes of any framework, with @telperion/ng-pack/mfe.' },
] as const;

export type GuideId = (typeof GUIDE_CATALOG)[number]['id'];
