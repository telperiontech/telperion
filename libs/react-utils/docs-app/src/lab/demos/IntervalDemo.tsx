import { useState } from 'react';
import { useInterval } from '@telperion/react-utils/hooks/interval.hook';

const PERIODS = [250, 1000] as const;

/** Ticks every `period` ms while mounted; a new period restarts the interval */
function Ticker({ period }: { period: number }) {
	const [ticks, setTicks] = useState(0);

	useInterval(period, () => setTicks((value) => value + 1));

	return <p className="lab-value">{ticks} ticks</p>;
}

/** `useInterval` runs a callback on a timer and clears it on unmount */
export function IntervalDemo() {
	const [period, setPeriod] = useState<number>(PERIODS[1]);
	const [running, setRunning] = useState(true);

	return (
		<section className="lab-card">
			{running ? <Ticker period={period} /> : <p className="lab-value lab-muted">stopped</p>}
			<div className="lab-row">
				<button type="button" className="lab-button" onClick={() => setRunning((value) => !value)}>
					{running ? 'Unmount' : 'Mount again'}
				</button>
				{PERIODS.map((option) => (
					<label key={option} className="lab-choice">
						<input type="radio" name="period" checked={period === option} onChange={() => setPeriod(option)} />
						every {option} ms
					</label>
				))}
			</div>
		</section>
	);
}
