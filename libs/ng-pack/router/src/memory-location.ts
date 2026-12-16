import { type LocationChangeEvent, type LocationChangeListener, PlatformLocation } from '@angular/common';
import { computed, type EnvironmentProviders, makeEnvironmentProviders, signal, type WritableSignal } from '@angular/core';
import { minMax } from '@telperion/js-utils/math';
import { filter, Subject } from 'rxjs';

/** Options of {@link provideMemoryLocation}. */
export interface MemoryLocationOptions {
  /** The URL the app starts at, e.g. `'/settings?tab=general'`; `'/'` by default */
  readonly url?: string;
}

/**
 * A `PlatformLocation` that keeps the router's history in memory: navigation never reads or changes the
 * address bar, and `back()` / `forward()` move through the app's own history.
 *
 * For pages whose URL is not the app's to change: a browser extension's new tab or popup, an embedded widget,
 * a dialog with its own routes. Provide it with {@link provideMemoryLocation}.
 *
 * Behaves as the browser's history does: `pushState` drops the entries after the current one, `replaceState`
 * keeps them, and only moving through history (`back`, `forward`, `historyGo`) tells the listeners, with a
 * `popstate` and, when the hash changed, a `hashchange`.
 */
export class MemoryPlatformLocation extends PlatformLocation {
  /** Base of the parsed URLs (a reserved, never resolved host); only their path, query and hash are read */
  static readonly #base = 'http://memory.invalid';

  readonly #history: WritableSignal<MemoryHistory>;
  readonly #current = computed(() => this.#history().entries[this.#history().index]);
  readonly #events = new Subject<LocationChangeEvent>();

  /** @param url The URL the history starts at */
  constructor(url = '/') {
    super();
    this.#history = signal({ entries: [MemoryPlatformLocation.#entry(null, url)], index: 0 });
  }

  get href(): string {
    return MemoryPlatformLocation.#relative(this.#current().url);
  }

  get protocol(): string {
    return '';
  }

  get hostname(): string {
    return '';
  }

  get port(): string {
    return '';
  }

  get pathname(): string {
    return this.#current().url.pathname;
  }

  get search(): string {
    return this.#current().url.search;
  }

  get hash(): string {
    return this.#current().url.hash;
  }

  getBaseHrefFromDOM(): string {
    return '';
  }

  getState(): unknown {
    return this.#current().state;
  }

  onPopState(fn: LocationChangeListener): VoidFunction {
    return this.#listen('popstate', fn);
  }

  onHashChange(fn: LocationChangeListener): VoidFunction {
    return this.#listen('hashchange', fn);
  }

  pushState(state: unknown, _title: string, url: string): void {
    this.#dispatch(MemoryPlatformLocation.#push(state, url));
  }

  replaceState(state: unknown, _title: string, url: string): void {
    this.#dispatch(MemoryPlatformLocation.#replace(state, url));
  }

  back(): void {
    this.historyGo(-1);
  }

  forward(): void {
    this.historyGo(1);
  }

  override historyGo(relativePosition = 0): void {
    this.#dispatch(MemoryPlatformLocation.#go(relativePosition));
  }

  /** Applies a change to the history and tells the listeners what it says to */
  #dispatch(change: MemoryChange): void {
    const { history, events } = change(this.#history());

    this.#history.set(history);
    events.forEach(event => this.#events.next(event));
  }

  #listen(type: string, fn: LocationChangeListener): VoidFunction {
    const subscription = this.#events.pipe(filter(event => event.type === type)).subscribe(fn);

    return () => subscription.unsubscribe();
  }

  /** A new entry after the current one, in place of the ones that were after it */
  static #push(state: unknown, url: string): MemoryChange {
    return ({ entries, index }) => ({
      history: { entries: [...entries.slice(0, index + 1), MemoryPlatformLocation.#entry(state, url)], index: index + 1 },
      events: [],
    });
  }

  /** The current entry, changed; the ones after it stay */
  static #replace(state: unknown, url: string): MemoryChange {
    return ({ entries, index }) => ({
      history: { entries: entries.with(index, MemoryPlatformLocation.#entry(state, url)), index },
      events: [],
    });
  }

  /** Moves through the history (staying inside it), with a `popstate` and, if the hash changed, a `hashchange` */
  static #go(by: number): MemoryChange {
    return ({ entries, index }) => {
      const to = minMax(0, entries.length - 1, index + by);
      const { state, url } = entries[to];
      const events = [
        { type: 'popstate', when: to !== index },
        { type: 'hashchange', when: url.hash !== entries[index].url.hash },
      ];

      return {
        history: { entries, index: to },
        events: events.filter(({ when }) => when).map(({ type }) => ({ type, state })),
      };
    };
  }

  static #entry(state: unknown, url: string): MemoryEntry {
    return { state, url: new URL(url, MemoryPlatformLocation.#base) };
  }

  static #relative({ pathname, search, hash }: URL): string {
    return `${pathname}${search}${hash}`;
  }
}

/** An entry of the memory history */
interface MemoryEntry {
  /** The state it was pushed with */
  readonly state: unknown;
  /** Its URL, parsed */
  readonly url: URL;
}

/** The memory history and where in it the app is */
interface MemoryHistory {
  readonly entries: readonly MemoryEntry[];
  readonly index: number;
}

/** A change of the memory history, and the events it gives the listeners */
type MemoryChange = (history: MemoryHistory) => { readonly history: MemoryHistory; readonly events: readonly LocationChangeEvent[] };

/**
 * Keeps the router's history in memory instead of the address bar: a {@link MemoryPlatformLocation} as the
 * app's `PlatformLocation`. Navigation, `routerLink`, guards and `Location.back()` work as usual; the URL the
 * user sees never changes, and a reload starts again at `url`.
 *
 * @example
 * ```ts
 * import { provideRouter } from '@angular/router';
 * import { provideMemoryLocation } from '@telperion/ng-pack/router';
 *
 * bootstrapApplication(App, {
 *   providers: [provideRouter(routes), provideMemoryLocation()],
 * });
 * ```
 *
 * @param options Where the app starts
 */
export function provideMemoryLocation({ url = '/' }: MemoryLocationOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: PlatformLocation, useFactory: () => new MemoryPlatformLocation(url) }]);
}
