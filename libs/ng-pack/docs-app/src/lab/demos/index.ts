import type { Type } from '@angular/core';
import type { DemoName } from '../../demos';
import { FetchDemo } from './fetch-demo';
import { StorageDemo } from './storage-demo';

/** The component of each demo */
export const DEMOS: Record<DemoName, Type<unknown>> = {
	storage: StorageDemo,
	fetch: FetchDemo,
};
