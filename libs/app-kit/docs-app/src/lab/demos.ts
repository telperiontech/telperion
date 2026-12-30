import type { ComponentType } from 'react';
import type { DemoName } from '../demos';
import { StrategyDemo } from './action/StrategyDemo';
import { NoticesDemo } from './notices/NoticesDemo';
import { RenewalDemo } from './session/RenewalDemo';

/** What a lab frame renders for each demo */
export const DEMOS: Record<DemoName, ComponentType> = {
	strategies: StrategyDemo,
	notices: NoticesDemo,
	renewal: RenewalDemo,
};
