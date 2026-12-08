import type { DemoName } from '../../demos';
import { FETCH_COPY } from './copy/fetch';
import { FORMS_COPY } from './copy/forms';
import { HTTP_COPY } from './copy/http';
import { IFRAME_COPY } from './copy/iframe';
import { MEDIA_COPY } from './copy/media';
import { SSE_COPY } from './copy/sse';
import { STORAGE_COPY } from './copy/storage';
import { TEMPLATES_COPY } from './copy/templates';

/** What the docs page shows above a demo's frame: its title, and the gist of the code the frame runs */
export interface DemoCopy {
	title: string;
	code: string;
	/** Features the frame lets the demo use (its `allow` attribute), e.g. `camera` */
	allow?: string;
}

export const DEMO_COPY: Record<DemoName, DemoCopy> = {
	storage: STORAGE_COPY,
	fetch: FETCH_COPY,
	http: HTTP_COPY,
	sse: SSE_COPY,
	forms: FORMS_COPY,
	templates: TEMPLATES_COPY,
	media: MEDIA_COPY,
	iframe: IFRAME_COPY,
};
