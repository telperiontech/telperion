import type { DemoName } from '../../demos';
import { CHECKS_COPY } from './copy/checks';
import { FIELDS_COPY } from './copy/fields';
import { FORM_COPY } from './copy/form';
import { PAGER_COPY } from './copy/pager';

/** What the docs page shows above a demo's frame: its title, and the gist of the code the frame runs */
export interface DemoCopy {
	title: string;
	code: string;
	/** Features the frame lets the demo use (its `allow` attribute), e.g. `camera` */
	allow?: string;
}

export const DEMO_COPY: Record<DemoName, DemoCopy> = {
	fields: FIELDS_COPY,
	checks: CHECKS_COPY,
	form: FORM_COPY,
	pager: PAGER_COPY,
};
