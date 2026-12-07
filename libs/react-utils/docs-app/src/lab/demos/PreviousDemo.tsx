import { useState } from 'react';
import { usePrevious } from '@telperion/react-utils/hooks/previous.hook';

/** The trend of a value, from its current and previous render */
const trend = (current: number, previous = current) => (current > previous ? 'up' : current < previous ? 'down' : 'same');

/** `usePrevious` remembers the value of the last render */
export function PreviousDemo() {
	const [count, setCount] = useState(0);
	const previous = usePrevious(count);

	return (
		<section className="lab-card">
			<div className="lab-row">
				<button type="button" className="lab-button" onClick={() => setCount((value) => value - 1)}>
					−1
				</button>
				<button type="button" className="lab-button" onClick={() => setCount((value) => value + 1)}>
					+1
				</button>
				<button type="button" className="lab-button lab-button-quiet" onClick={() => setCount((value) => value)}>
					Same value
				</button>
			</div>
			<dl className="lab-facts">
				<dt>count</dt>
				<dd>{count}</dd>
				<dt>usePrevious(count)</dt>
				<dd>{String(previous)}</dd>
				<dt>trend</dt>
				<dd>{trend(count, previous)}</dd>
			</dl>
		</section>
	);
}
