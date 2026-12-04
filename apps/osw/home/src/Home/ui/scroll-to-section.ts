import type { MouseEvent } from 'react';

/**
 * Click handler for an in-page `#id` link: scrolls instead of navigating, so the shell router
 * never sees the hash link.
 */
export const scrollToSection = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
	event.preventDefault();
	document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
