import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import type { LabClient } from './lab-client';
import { LabLink } from './lab-link';

/** One {@link LabLink} for the component's lifetime; render its frame with {@link LabFrame} */
export function useLabLink<C extends LabClient>(create: (frame: Promise<HTMLIFrameElement>) => C): LabLink<C> {
	return useConstant(() => new LabLink(create));
}
