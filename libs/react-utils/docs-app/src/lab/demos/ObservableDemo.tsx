import { useState } from 'react';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { useSubscribe } from '@telperion/react-utils/hooks/subscribe.hook';
import { interval, map, scan, Subject } from 'rxjs';

/** A clock that runs while it is mounted: its subscription ends when it unmounts */
function Clock({ onTick }: { onTick: (seconds: number) => void }) {
	const seconds$ = useConstant(() => interval(1000).pipe(map((tick) => tick + 1)));
	const seconds = useObservable(seconds$, 0);

	useSubscribe(seconds$, onTick, [seconds$, onTick]);

	return <p className="lab-value">{seconds} s</p>;
}

/** `useObservable` turns a stream into state; `useSubscribe` runs a side effect per value */
export function ObservableDemo() {
	const clicks$ = useConstant(() => new Subject<void>());
	const count = useObservable(useConstant(() => clicks$.pipe(scan((total) => total + 1, 0))), 0);
	const [mounted, setMounted] = useState(true);
	const [lastTick, setLastTick] = useState(0);

	return (
		<div className="lab-grid">
			<section className="lab-card">
				<h3>Clicks, counted by scan</h3>
				<p className="lab-value">{count}</p>
				<button type="button" className="lab-button" onClick={() => clicks$.next()}>
					Click
				</button>
			</section>
			<section className="lab-card">
				<h3>interval(1000)</h3>
				{mounted ? <Clock onTick={setLastTick} /> : <p className="lab-value lab-muted">unsubscribed</p>}
				<div className="lab-row">
					<button type="button" className="lab-button" onClick={() => setMounted((value) => !value)}>
						{mounted ? 'Unmount' : 'Mount again'}
					</button>
					<span className="lab-muted">useSubscribe saw {lastTick}</span>
				</div>
			</section>
		</div>
	);
}
