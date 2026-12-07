import type { ComponentType } from 'react';
import type { DemoName } from '../../demos';
import { AuthDemo } from './AuthDemo';
import { DebounceDemo } from './DebounceDemo';
import { FetchDemo } from './FetchDemo';
import { FormDemo } from './FormDemo';
import { IntervalDemo } from './IntervalDemo';
import { ObservableDemo } from './ObservableDemo';
import { PreviousDemo } from './PreviousDemo';
import { StorageDemo } from './StorageDemo';

/** The component each demo renders in its lab frame */
export const DEMOS: Record<DemoName, ComponentType> = {
	observable: ObservableDemo,
	previous: PreviousDemo,
	interval: IntervalDemo,
	debounce: DebounceDemo,
	fetch: FetchDemo,
	auth: AuthDemo,
	storage: StorageDemo,
	form: FormDemo,
};
