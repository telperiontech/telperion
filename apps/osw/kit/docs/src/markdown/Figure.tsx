import { createContext, useContext } from 'react';

/**
 * Resolves the `src` of a markdown image (`![alt](src)` on a line of its own). A docs remote
 * whose model keeps README image paths provides the URLs its bundle serves them at; a `src`
 * it does not know is used as it is.
 */
export const ImageSources = createContext<(src: string) => string | undefined>(() => undefined);

interface FigureProps {
	src: string;
	/** Alternative text, also shown as the caption */
	alt: string;
}

/** A screenshot or picture of a page of prose, captioned with its alternative text */
export function Figure({ src, alt }: FigureProps) {
	const resolve = useContext(ImageSources);

	return (
		<figure className="mt-6">
			<img src={resolve(src) ?? src} alt={alt} loading="lazy" className="w-full rounded-lg border border-neutral-40 shadow-sm" />
			{alt && <figcaption className="mt-2 text-center text-xs text-neutral-550">{alt}</figcaption>}
		</figure>
	);
}
