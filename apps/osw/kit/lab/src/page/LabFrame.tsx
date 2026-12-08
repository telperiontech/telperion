import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import type { LabLink } from './lab-link';
import { LabUrl } from './lab-url';

interface LabFrameProps {
	link: LabLink;
	/** The lab page's query, e.g. which demo the frame runs */
	params?: Record<string, string>;
	title: string;
	/** Height until the frame reports its content's */
	initialHeight?: number;
	/** Features the lab page may use, as the frame's `allow` attribute: e.g. `camera; microphone` for a demo of media tracks */
	allow?: string;
	className?: string;
}

/**
 * A lab frame at the bottom of a panel: the remote's lab page on the remote's own origin, sized
 * to its content. The docs page draws the border; the frame draws inside it.
 */
export function LabFrame({ link, params, title, initialHeight = 64, allow, className = '' }: LabFrameProps) {
	const height = useObservable(link.client.height$, initialHeight);

	return (
		<iframe
			src={LabUrl.of(params)}
			title={title}
			allow={allow}
			onLoad={(event) => link.loaded(event.currentTarget)}
			style={{ height }}
			className={`block w-full rounded-b-xl border-0 border-t border-dashed border-neutral-110 transition-[height] duration-150 ${className}`}
		/>
	);
}
