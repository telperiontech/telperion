import type { DemoName, DemoRequest } from '../../demos';
import { JWT_AUTH_COPY } from './copy/jwt-auth';

/** One request the docs page offers to send */
export interface DemoCase {
	label: string;
	/** What the request carries besides its method and path, e.g. which token */
	detail?: string;
	request: DemoRequest;
}

/** What the docs page shows of a demo: its title, the gist of the Nest app, and the requests to send it */
export interface DemoCopy {
	title: string;
	code: string;
	cases: readonly DemoCase[];
}

export const DEMO_COPY: Record<DemoName, DemoCopy> = {
	'jwt-auth': JWT_AUTH_COPY,
};
