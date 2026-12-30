import type { MfeState } from '@telperion/mfe';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { MountNotice } from './MountNotice';
import { Remotes } from './remotes';
import { ShellAddress } from './shell-address';
import { ShellLab } from './shell-lab';

const LOADING: MfeState = { status: 'loading' };
const NO_LINES: readonly string[] = [];

/** The demo shell: its address, its navigation, the element its remotes are mounted in, and the log */
export function ShellDemo() {
	const lab = useConstant(() => new ShellLab());
	const selected = useObservable(lab.selected$, Remotes.names[0]);
	const url = useObservable(lab.url$, ShellAddress.start);
	const state = useObservable(lab.state$, LOADING);
	const log = useObservable(lab.log$, NO_LINES);

	return (
		<div className="lab-grid">
			<section className="lab-card" aria-label="Shell">
				<div className="lab-address">
					<button type="button" className="lab-button" onClick={lab.back}>
						Back
					</button>
					<output aria-label="Address">{url}</output>
				</div>
				<nav className="lab-group" aria-label="Remotes">
					{Remotes.names.map((name) => (
						<button key={name} type="button" className="lab-button" aria-pressed={name === selected} onClick={() => lab.select(name)}>
							{name}
						</button>
					))}
				</nav>
				<div className="lab-outlet">
					<MountNotice state={state} retry={lab.retry} />
					<div ref={lab.attach} />
				</div>
			</section>
			<section className="lab-card" aria-label="Log">
				<h3>Log, newest first</h3>
				<ol className="lab-log" reversed>
					{log.map((line, index) => <li key={index}>{line}</li>).reverse()}
				</ol>
			</section>
		</div>
	);
}
