import type { Type } from '@angular/core';
import type { DemoName } from '../../demos';
import { ChecksDemo } from './checks-demo';
import { FieldsDemo } from './fields-demo';
import { FormDemo } from './form-demo';
import { PagerDemo } from './pager-demo';

/** The component of each demo */
export const DEMOS: Record<DemoName, Type<unknown>> = {
	fields: FieldsDemo,
	checks: ChecksDemo,
	form: FormDemo,
	pager: PagerDemo,
};
