import { LabClient } from '@osw/lab/page';
import { Request } from '@telperion/messenger';
import type { Observable } from 'rxjs';
import type { LabRecord, ScenarioName } from '../../scenarios';

/** The page's end of the lab: asks it to run, stop and break streams, and reads its timeline */
export class SseLabClient extends LabClient {
	/** The timeline of the lab's client and its Service Worker, in arrival order */
	readonly log$: Observable<LabRecord> = LabClient.lazy(() => this.log());

	@Request('log')
	log(): Observable<LabRecord> {
		return null!;
	}

	@Request('run', { single: true })
	run(_name: ScenarioName): Promise<ScenarioName> {
		return null!;
	}

	@Request('stop', { single: true })
	stop(): Promise<null> {
		return null!;
	}

	@Request('drop', { single: true })
	drop(): Promise<null> {
		return null!;
	}
}
