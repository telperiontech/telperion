import { type LocationChangeEvent, type LocationChangeListener, PlatformLocation } from '@angular/common';
import { DOCUMENT, ErrorHandler, inject, Injector, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';
import type { MfeNavigateOptions, MfeProps } from '@telperion/mfe';
import { currentValue } from '@telperion/rx-utils/current-value';
import { catchError, defer, filter, map, merge, of, Subject, switchMap } from 'rxjs';

/** Where the remote is, and what its router remembers of it */
interface Entry {
  readonly url: URL;
  readonly state: unknown;
}

/** A change of the address the remote asks the shell for */
interface Request {
  readonly url: URL;
  readonly options: MfeNavigateOptions;
}

/**
 * The address bar of a remote's router: the shell's `navigation`. The router reads the shell's address, asks the shell for
 * every change, and hears of the shell's own ones as it hears of Back. When the shell refuses to go somewhere, the router
 * returns to where the shell is.
 *
 * Create it in an injection context; it follows the shell until that is destroyed.
 */
export class ShellPlatformLocation extends PlatformLocation {
  readonly #document = inject(DOCUMENT);
  readonly #injector = inject(Injector);
  readonly #props: Pick<MfeProps, 'basePath' | 'navigation'>;
  readonly #entry;
  readonly #requests = new Subject<Request>();
  readonly #events = new Subject<LocationChangeEvent>();

  constructor(props: Pick<MfeProps, 'basePath' | 'navigation'>) {
    super();
    this.#props = props;
    this.#entry = signal<Entry>({ url: this.#shellUrl(), state: null });

    const refused$ = this.#requests.pipe(
      // Only the last one counts: the shell answers `false` for one that another took the place of
      switchMap(({ url, options }) => defer(() => this.#props.navigation.navigate(ShellPlatformLocation.#path(url), options)).pipe(
        catchError((error: unknown) => {
          this.#injector.get(ErrorHandler).handleError(error);

          return of(false);
        }),
      )),
      filter(went => !went),
      map(() => this.#shellUrl()),
    );

    merge(this.#props.navigation.url$.pipe(map(url => this.#parse(url))), refused$)
      .pipe(filter(url => !this.#isAt(url)), takeUntilDestroyed())
      .subscribe(url => {
        this.#entry.set({ url, state: null });
        this.#events.next({ type: 'popstate', state: null });
      });
  }

  get href(): string {
    return this.#entry().url.href;
  }

  get protocol(): string {
    return this.#entry().url.protocol;
  }

  get hostname(): string {
    return this.#entry().url.hostname;
  }

  get port(): string {
    return this.#entry().url.port;
  }

  get pathname(): string {
    return this.#entry().url.pathname;
  }

  get search(): string {
    return this.#entry().url.search;
  }

  get hash(): string {
    return this.#entry().url.hash;
  }

  getBaseHrefFromDOM(): string {
    return this.#props.basePath;
  }

  getState(): unknown {
    return this.#entry().state;
  }

  onPopState(fn: LocationChangeListener): VoidFunction {
    const subscription = this.#events.subscribe(fn);

    return () => subscription.unsubscribe();
  }

  /** A change of the fragment is a `popstate` here */
  onHashChange(): VoidFunction {
    return () => undefined;
  }

  pushState(state: unknown, _title: string, url: string): void {
    this.#request(state, url, { replace: false });
  }

  replaceState(state: unknown, _title: string, url: string): void {
    this.#request(state, url, { replace: true });
  }

  /** The browser's own Back: the shell hears it, and tells the remote */
  back(): void {
    this.historyGo(-1);
  }

  forward(): void {
    this.historyGo(1);
  }

  override historyGo(relativePosition = 0): void {
    this.#document.defaultView?.history.go(relativePosition);
  }

  #request(state: unknown, address: string, options: MfeNavigateOptions): void {
    const url = this.#parse(address);
    // The router repeats the address it was given, e.g. at the start: that is nothing to ask for
    const requests = this.#isAt(url) ? [] : [{ url, options }];

    this.#entry.set({ url, state });
    requests.forEach(request => this.#requests.next(request));
  }

  #isAt({ href }: URL): boolean {
    return href === this.#entry().url.href;
  }

  #shellUrl(): URL {
    return this.#parse(currentValue(this.#props.navigation.url$, this.#props.basePath));
  }

  /** Without the slash Angular writes behind the base path for the remote's first page */
  #parse(address: string): URL {
    const url = new URL(address, this.#document.location.href);

    url.pathname = withoutTrailingSlash(url.pathname);

    return url;
  }

  static #path({ pathname, search, hash }: URL): string {
    return `${pathname}${search}${hash}`;
  }
}
