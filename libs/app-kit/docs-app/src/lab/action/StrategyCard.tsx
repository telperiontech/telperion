import type { ActionStrategy } from '@telperion/app-kit/action';
import { StrategyLab } from './strategy-lab';
import { Tracks, type Track } from './track';

interface StrategyCardProps {
	strategy: ActionStrategy;
	rule: string;
	tracks: readonly Track[];
	now: number;
}

/** The time a card shows at least, so a single run does not fill it */
const SPAN = StrategyLab.duration * 4;

/** The calls of one action on a time line that all cards share */
export function StrategyCard({ strategy, rule, tracks, now }: StrategyCardProps) {
	const from = tracks[0]?.calledAt ?? 0;
	const span = Math.max(now - from, SPAN);
	const number = (id: number) => tracks.findIndex((track) => track.id === id) + 1;
	const place = (start: number, end: number) => ({ left: `${((start - from) / span) * 100}%`, width: `${(Math.max(end - start, 0) / span) * 100}%` });

	return (
		<section className="lab-card" aria-label={strategy}>
			<h3>
				<code>{strategy}</code> <span className="lab-muted">{rule}</span>
			</h3>
			<ol className="lab-tracks">
				{tracks.map((track) => {
					const { kind, label } = Tracks.status(track, number);
					const end = track.endedAt ?? now;

					return (
						<li key={track.id}>
							<span className="lab-number">{number(track.id)}</span>
							<span className="lab-line" aria-hidden="true">
								<span className="lab-bar lab-bar-waiting" style={place(track.calledAt, track.startedAt ?? end)} />
								{track.startedAt !== undefined && <span className={`lab-bar lab-bar-${kind}`} style={place(track.startedAt, end)} />}
							</span>
							<span className={`lab-status lab-status-${kind}`}>{label}</span>
						</li>
					);
				})}
			</ol>
			{!tracks.length && <p className="lab-muted">No calls yet.</p>}
		</section>
	);
}
