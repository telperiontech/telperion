import { mountMfe, type MfeState } from '@telperion/mfe';
import { distinctUntilChanged, filter, map, merge, ReplaySubject, scan, shareReplay, startWith, Subject, switchMap, type Observable } from 'rxjs';
import { Remotes, type RemoteName } from './remotes';
import { ShellAddress } from './shell-address';
import type { ShellContext } from './shell-context';

/** The demo shell: its address, the remote that lives there, how its mount is doing, and a log of both sides */
export class ShellLab {
	readonly #hosts = new ReplaySubject<HTMLElement | null>(1);
	readonly #retries = new Subject<void>();
	readonly #messages = new Subject<string>();
	readonly #address = new ShellAddress();
	readonly #context: ShellContext = { user: 'Ada', log: (text) => this.#messages.next(text) };

	readonly url$: Observable<string> = this.#address.url$;
	/** The remote of the address. It stays while the address changes below its path */
	readonly selected$: Observable<RemoteName> = this.url$.pipe(map(Remotes.at), distinctUntilChanged());

	readonly #mounts$ = this.#hosts.pipe(
		filter((host) => host !== null),
		distinctUntilChanged(),
		switchMap((host) => this.selected$.pipe(switchMap((name) => this.#mount(host, name)))),
		// One mount for every reader, for as long as the frame lives
		shareReplay(1),
	);

	readonly state$: Observable<MfeState> = this.#mounts$.pipe(map(({ state }) => state));

	/** What the shell saw and what the remotes said, oldest first */
	readonly log$: Observable<readonly string[]> = merge(
		this.#messages,
		this.#mounts$.pipe(map(({ name, state }) => `shell: ${name} → ${state.status}`)),
	).pipe(
		scan((log, line) => [...log, line], [] as readonly string[]),
		shareReplay(1),
	);

	/** The element the remotes are mounted in, as a React `ref` */
	readonly attach = (host: HTMLElement | null): void => this.#hosts.next(host);
	readonly select = (name: RemoteName): void => void this.#address.navigation.navigate(`/${name}`);
	readonly back = this.#address.back;
	readonly retry = (): void => this.#retries.next();

	/** The remote, mounted again on every retry */
	#mount(host: HTMLElement, name: RemoteName): Observable<{ name: RemoteName; state: MfeState }> {
		return this.#retries.pipe(
			startWith(undefined),
			switchMap((_, attempt) => mountMfe({
				load: () => Remotes.load(name, attempt),
				host,
				basePath: `/${name}`,
				navigation: this.#address.navigation,
				setTitle: (title) => this.#messages.next(`shell: title “${title}”`),
				contexts: { 1: () => this.#context },
			})),
			map((state) => ({ name, state })),
		);
	}
}
