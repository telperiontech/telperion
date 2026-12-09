import type { AnyMarbleScenario } from '../types';
import fromCallback from './from-callback';
import alongside from './operators/alongside';
import collectByKey from './operators/collect-by-key';
import debounceTimeBuffer from './operators/debounce-time-buffer';
import exponentialMovingAverage from './operators/exponential-moving-average';
import holdTrue from './operators/hold-true';
import mapTo from './operators/map-to';
import pluck from './operators/pluck';
import shareLast from './operators/share-last';
import untilLast from './operators/until-last';
import replayByKey from './replay-by-key';
import toAsyncIteratable from './to-async-iteratable';

/** Marble scenarios by module id (the docs entry id), e.g. `operators/pluck` */
export const scenarios: Record<string, AnyMarbleScenario[]> = {
	'from-callback': fromCallback,
	'operators/alongside': alongside,
	'operators/collect-by-key': collectByKey,
	'operators/debounce-time-buffer': debounceTimeBuffer,
	'operators/exponential-moving-average': exponentialMovingAverage,
	'operators/hold-true': holdTrue,
	'operators/map-to': mapTo,
	'operators/pluck': pluck,
	'operators/share-last': shareLast,
	'operators/until-last': untilLast,
	'replay-by-key': replayByKey,
	'to-async-iteratable': toAsyncIteratable,
};
