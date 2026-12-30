import { pkceChallenge, randomToken } from '@telperion/js-utils/crypto';
import { minutes } from '@telperion/js-utils/time';
import type { ReactiveStorage } from '@telperion/reactive-storage/reactive-storage';
import { concatMap, defaultIfEmpty, defer, filter, from, last, map, type Observable, of, switchMap, take, throwIfEmpty } from 'rxjs';

/** Options of {@link PendingSignIns} */
export interface PendingSignInsOptions<Store extends string = string> {
  /**
   * The store that holds the sign-ins under way and nothing else
   *
   * @default 'sign-ins'
   */
  store?: Store;

  /**
   * How long a sign-in may take, in milliseconds. Longer than everything the server allows for it together, e.g. ten
   * minutes at the identity provider and one for the code
   *
   * @default 15 minutes
   */
  lifetime?: number;
}

/** What is stored of a sign-in under its challenge */
interface PendingSignIn {
  readonly verifier: string;
  /** Milliseconds since the epoch */
  readonly begun: number;
}

/**
 * The sign-ins under way in this browser, for an app that gets its session with a single-use code in its address.
 *
 * A code alone signs in whoever opens the address, so somebody could send you the end of a sign-in of their own, and you
 * would work in their account. So each sign-in has a random verifier that stays in this browser (PKCE). Its hash, the
 * challenge, goes through the addresses, and the server takes a code only with its verifier. `SignInCodes` of
 * `@telperion/nest-pack/sign-in` is the server's side.
 *
 * ```ts
 * const pending = new PendingSignIns(new ReactiveWebLocalStorage('my-app'));
 *
 * // The sign-in button: a button and not a link, as the verifier must be stored before the browser leaves
 * pending.begin().subscribe(challenge => location.assign(`${api}/auth/login?${new URLSearchParams({ challenge })}`));
 *
 * // The page the sign-in ends at, with `code` and `challenge` in its address
 * pending.take(challenge).pipe(switchMap(verifier => exchange({ code, verifier }))).subscribe(grant => session.start(grant));
 * ```
 *
 * Use a storage that all tabs share, like `localStorage`: a person who creates an account may come back in the tab that
 * their mail program opened. Several sign-ins at once do not disturb each other.
 */
export class PendingSignIns<Store extends string = string> {
  /** This browser began no such sign-in, finished it already, or it took too long */
  static readonly Unknown = class UnknownSignIn extends Error {
    override readonly name = 'UnknownSignIn';

    constructor() {
      super('This browser has no such sign-in under way');
    }
  };

  static readonly #CHALLENGE = /^[\w-]{43}$/;

  readonly #storage: Pick<ReactiveStorage<Store>, 'get' | 'set' | 'delete'>;
  readonly #store: Store;
  readonly #lifetime: number;

  constructor(
    storage: Pick<ReactiveStorage<Store>, 'get' | 'set' | 'delete'>,
    { store = 'sign-ins' as Store, lifetime = minutes(15) }: PendingSignInsOptions<Store> = {},
  ) {
    this.#storage = storage;
    this.#store = store;
    this.#lifetime = lifetime;
  }

  /**
   * Begins a sign-in, and forgets the ones that took too long.
   *
   * @returns The challenge for the server, once the verifier is stored. Cold: each subscription begins a sign-in
   */
  begin(): Observable<string> {
    return this.#forgetOld().pipe(
      map(() => randomToken()),
      switchMap(verifier => from(pkceChallenge(verifier)).pipe(
        switchMap(challenge => from(this.#storage.set(this.#store, challenge, { verifier, begun: Date.now() } satisfies PendingSignIn)).pipe(
          map(() => challenge),
        )),
      )),
    );
  }

  /**
   * The verifier of a sign-in, once: it is forgotten before it is given.
   *
   * @param challenge The challenge that came back in the address. It may be anything: what is no challenge of this
   *   browser is unknown, and changes nothing
   * @returns The verifier, or a failure with {@link PendingSignIns.Unknown}
   */
  take(challenge: string | null | undefined): Observable<string> {
    return of(challenge ?? '').pipe(
      // It is a path in the store, so nothing else may reach it
      filter(value => PendingSignIns.#CHALLENGE.test(value)),
      switchMap(known => this.#saved<PendingSignIn>(known).pipe(
        filter(signIn => this.#isUnderWay(signIn)),
        switchMap(({ verifier }) => from(this.#storage.delete(this.#store, known)).pipe(map(() => verifier))),
      )),
      throwIfEmpty(() => new PendingSignIns.Unknown()),
    );
  }

  #forgetOld(): Observable<unknown> {
    return this.#saved<Readonly<Record<string, PendingSignIn>>>('').pipe(
      switchMap(signIns => Object.entries(signIns ?? {})),
      filter(([, signIn]) => !this.#isUnderWay(signIn)),
      concatMap(([challenge]) => this.#storage.delete(this.#store, challenge)),
      defaultIfEmpty(undefined),
      last(),
    );
  }

  /** What is stored at this moment, also by another tab */
  #saved<Value>(path: string): Observable<Value | undefined> {
    return defer(() => this.#storage.get<Value | undefined>(this.#store, path, { fresh: true })).pipe(take(1));
  }

  #isUnderWay(signIn: PendingSignIn | null | undefined): signIn is PendingSignIn {
    return Number(signIn?.begun) > Date.now() - this.#lifetime;
  }
}
