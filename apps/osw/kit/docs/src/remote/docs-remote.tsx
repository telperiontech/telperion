import { StrictMode, type ComponentType } from 'react';
import * as ReactDOM from 'react-dom/client';
import type { OswRemote } from '@osw/core';
import { SITE_TITLE } from '../meta/page-title';

/**
 * The Module Federation `bootstrap` of a docs remote: mounts `Docs` into the shell's element,
 * and on unmount resets the document title to the site's. The shell resets it on navigation too, but
 * the leaving remote still renders the new path once before it unmounts, and sets its own title again.
 */
export function docsRemote(Docs: ComponentType): OswRemote['bootstrap'] {
	return (element) => {
		const root = ReactDOM.createRoot(element);

		root.render(
			<StrictMode>
				<Docs />
			</StrictMode>
		);

		return () => {
			root.unmount();
			document.title = SITE_TITLE;
		};
	};
}
