import type { FetchDemoCopy } from '@osw/lab/page';
import type { DemoName, DemoRequest } from '../../demos';
import { ACCESS_COPY } from './copy/access';
import { BEARER_TOKEN_COPY } from './copy/bearer-token';
import { CLAIM_BINDING_COPY } from './copy/claim-binding';
import { DTOS_COPY } from './copy/dtos';
import { JWT_AUTH_COPY } from './copy/jwt-auth';
import { SIGN_IN_COPY } from './copy/sign-in';

/** What the docs page shows of a demo: its title, the gist of the Nest app, and the requests to send it */
export type DemoCopy = FetchDemoCopy<DemoRequest>;

export const DEMO_COPY: Record<DemoName, DemoCopy> = {
	'jwt-auth': JWT_AUTH_COPY,
	'bearer-token': BEARER_TOKEN_COPY,
	'claim-binding': CLAIM_BINDING_COPY,
	access: ACCESS_COPY,
	dtos: DTOS_COPY,
	'sign-in': SIGN_IN_COPY,
};
