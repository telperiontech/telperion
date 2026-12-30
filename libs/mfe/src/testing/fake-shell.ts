import { BehaviorSubject } from 'rxjs';

import type { MfeProps, MfeTheme } from '../contract';

/** Options of {@link fakeShell} */
export interface FakeShellOptions<C> {
  /** @default '/' */
  readonly basePath?: string;
  /**
   * The address the remote starts at
   *
   * @default the base path
   */
  readonly url?: string;
  /** The shell's services */
  readonly context: C;
}

/** A shell for the tests of a remote: what a remote gets, and what it did with it */
export interface FakeShell<C> {
  /** What `bootstrap` gets */
  readonly props: MfeProps<C>;
  /** The address the page shows */
  readonly url: string;
  /** Every address in the history, the current one last */
  readonly history: readonly string[];
  /** The title the remote gave last, `''` before */
  readonly title: string;
  /** Goes to an address, as a click in the shell or Back does */
  go(url: string): void;
  /** Refuses the next navigation the remote asks for */
  refuse(): void;
  /** Shows the page in another theme; `light` at first */
  setTheme(theme: MfeTheme): void;
  /** Shows the page in another language; `en` at first */
  setLanguage(language: string): void;
}

/**
 * A shell for the tests of a remote, without a page around it:
 *
 * ```ts
 * import { fakeShell } from '@telperion/mfe/testing';
 *
 * const shell = fakeShell({ basePath: '/billing', url: '/billing/invoices', context });
 * const unmount = await bootstrap(host, shell.props);
 *
 * shell.go('/billing/plan');
 * expect(shell.title).toBe('Your plan');
 * ```
 */
export function fakeShell<C>({ basePath = '/', url = basePath, context }: FakeShellOptions<C>): FakeShell<C> {
  const history$ = new BehaviorSubject<readonly string[]>([url]);
  const url$ = new BehaviorSubject(url);
  const title$ = new BehaviorSubject('');
  const theme$ = new BehaviorSubject<MfeTheme>('light');
  const language$ = new BehaviorSubject('en');
  const refusing$ = new BehaviorSubject(false);
  const show = (address: string, kept: readonly string[]) => {
    history$.next([...kept, address]);
    url$.next(address);
  };

  return {
    props: {
      basePath,
      navigation: {
        url$: url$.asObservable(),
        navigate: async (address, { replace = false } = {}) => {
          const refused = refusing$.value;

          refusing$.next(false);

          // A router repeats the address it was told, which changes nothing
          if (!refused && address !== url$.value) {
            show(address, replace ? history$.value.slice(0, -1) : history$.value);
          }

          return !refused;
        },
      },
      setTitle: title => title$.next(title),
      theme$: theme$.asObservable(),
      language$: language$.asObservable(),
      context,
    },
    get url() {
      return url$.value;
    },
    get history() {
      return history$.value;
    },
    get title() {
      return title$.value;
    },
    go: address => show(address, history$.value),
    refuse: () => refusing$.next(true),
    setTheme: theme => theme$.next(theme),
    setLanguage: language => language$.next(language),
  };
}
