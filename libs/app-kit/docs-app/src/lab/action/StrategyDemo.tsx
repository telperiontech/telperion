import type { ActionStrategy } from '@telperion/app-kit/action';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { Boards } from './board';
import { StrategyCard } from './StrategyCard';
import { StrategyLab, type BoardView } from './strategy-lab';
import { Tracks } from './track';
import './strategies.css';

const RULES: Record<ActionStrategy, string> = {
	exhaust: 'ignores a call during a run',
	switch: 'replaces the run',
	concat: 'waits for its turn',
	merge: 'runs next to the others',
	join: 'shares the run',
	trailing: 'runs once more, with the newest',
};
const IDLE: BoardView = { board: Boards.empty, now: 0 };

/** One button that calls six actions, and a time line of what each made of the calls */
export function StrategyDemo() {
	const lab = useConstant(() => new StrategyLab());
	const { board, now } = useObservable(lab.view$, IDLE);
	const open = board.some(Tracks.isOpen);
	const presses = Boards.presses(board);

	return (
		<>
			<div className="lab-row">
				<button type="button" className="lab-button" disabled={open && presses >= StrategyLab.limit} onClick={() => lab.presses.next()}>
					Start a call
				</button>
				<button type="button" className="lab-button lab-button-quiet" disabled={!open} onClick={() => lab.cancels.next()}>
					Cancel
				</button>
				<span className="lab-muted">Press it a few times quickly. A press after all runs ended starts over.</span>
			</div>
			<div className="lab-grid lab-strategies">
				{StrategyLab.strategies.map((strategy) => (
					<StrategyCard
						key={strategy}
						strategy={strategy}
						rule={RULES[strategy]}
						tracks={board.filter((track) => track.strategy === strategy)}
						now={now}
					/>
				))}
			</div>
			<ul className="lab-legend" aria-label="Legend">
				<li><span className="lab-swatch lab-bar-waiting" /> waiting</li>
				<li><span className="lab-swatch lab-bar-running" /> running</li>
				<li><span className="lab-swatch lab-bar-done" /> done</li>
				<li><span className="lab-swatch lab-bar-stopped" /> stopped</li>
			</ul>
		</>
	);
}
