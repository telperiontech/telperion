import type { MfeRemoteModule } from '@telperion/mfe';
import { firstValueFrom, switchMap, timer } from 'rxjs';
import type { ShellContext } from '../shell-context';

export type RemoteName = 'calendar' | 'clock' | 'reports';

type Load = () => Promise<MfeRemoteModule<ShellContext>>;

/** The remotes of the demo shell, each a chunk of its own loaded by `import()` */
export class Remotes {
	/** A slow network, so the loading state is there to see */
	static readonly #delay = 900;

	/** What each attempt to load a remote does; the last one stands for all later attempts */
	static readonly #attempts: Record<RemoteName, readonly Load[]> = {
		calendar: [() => import('./calendar')],
		clock: [() => import('./clock')],
		reports: [() => Promise.reject(new Error('The remote is unreachable')), () => import('./reports')],
	};

	static readonly names = Object.keys(Remotes.#attempts) as RemoteName[];

	/** The remote an address belongs to; the first one for an address of none */
	static at(url: string): RemoteName {
		return Remotes.names.find((name) => `${url}/`.startsWith(`/${name}/`)) ?? Remotes.names[0];
	}

	static load(name: RemoteName, attempt: number): ReturnType<Load> {
		const attempts = Remotes.#attempts[name];
		const load = attempts[Math.min(attempt, attempts.length - 1)];

		return firstValueFrom(timer(Remotes.#delay).pipe(switchMap(load)));
	}
}
