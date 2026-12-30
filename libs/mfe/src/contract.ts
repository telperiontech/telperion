import type { Observable } from 'rxjs';

/** How {@link MfeNavigation.navigate} goes to a page */
export interface MfeNavigateOptions {
  /** Replaces the page in the browser's history instead of adding one, e.g. for a filter or a tab */
  readonly replace?: boolean;
}

/**
 * The address bar, as a shell gives it to a remote. Only the shell writes the browser's history: a remote with a router
 * follows {@link url$} and asks for every change with {@link navigate}. A plain `<a href>` in a remote needs neither, as
 * `mountMfe` takes its click.
 */
export interface MfeNavigation {
  /**
   * The address the page shows, as a path with query and fragment (`/calendar/5?view=week#today`): the current one at
   * once, then every other one. A remote gets only those below its base path, until it is unmounted.
   */
  readonly url$: Observable<string>;
  /**
   * Goes to a page: the remote's own, the shell's, or another remote's
   *
   * @param url A path of the site, with its query and fragment
   * @returns Whether the shell went there. It may refuse, or send the person elsewhere, e.g. to sign in
   */
  navigate(url: string, options?: MfeNavigateOptions): Promise<boolean>;
}

/** The colours the page is shown in */
export type MfeTheme = 'light' | 'dark';

/**
 * What a shell hands to a remote when it mounts it
 *
 * @template C The shell's own services for its remotes (session, API addresses, …)
 */
export interface MfeProps<C = unknown> {
  /** Absolute path the remote is mounted under, e.g. `/calendar`; its pages are below it */
  readonly basePath: string;
  /** The address bar */
  readonly navigation: MfeNavigation;
  /** Names the page. The shell decides what the browser's tab shows, e.g. with the site's name behind it */
  readonly setTitle: (title: string) => void;
  /**
   * The theme the remote is shown in, now and on every change. Colours that come from the shell's CSS variables or
   * `light-dark()` change by themselves; this is for what CSS does not reach, such as a canvas or a map.
   */
  readonly theme$: Observable<MfeTheme>;
  /** The language around the remote (its closest `lang`, e.g. `en`; empty without one), now and on every change */
  readonly language$: Observable<string>;
  /** The shell's services */
  readonly context: C;
}

/** Takes a mounted remote down */
export type MfeUnmount = () => void | Promise<void>;

/**
 * Starts a remote inside `host` and returns what takes it down: the one function a remote exposes, whatever
 * framework renders it.
 *
 * ```tsx
 * import type { MfeBootstrap } from '@telperion/mfe';
 *
 * export const bootstrap: MfeBootstrap<ShellContext> = (host, { context }) => {
 *   const root = createRoot(host);
 *
 *   root.render(<App shell={context} />);
 *
 *   return () => root.unmount();
 * };
 * ```
 *
 * @template C The shell's services, see {@link MfeProps}
 */
export type MfeBootstrap<C = unknown> = (host: HTMLElement, props: MfeProps<C>) => MfeUnmount | Promise<MfeUnmount>;

/**
 * The module a remote exposes
 *
 * @template C The shell's services, see {@link MfeProps}
 */
export interface MfeRemoteModule<C = unknown> {
  readonly bootstrap: MfeBootstrap<C>;
  /**
   * The remote's stylesheets: in the page exactly while the remote is, and loaded before it starts.
   *
   * ```ts
   * export const styles = [new URL('./remote.css', import.meta.url)];
   * ```
   *
   * They apply to the whole page, so put their rules into `@scope (<the remote's root element>)`. A `URL`, because a
   * relative path would be one of the shell's.
   */
  readonly styles?: readonly URL[];
  /**
   * The version of the shell's contract (of its `context`) the remote was written for. The shell gives it the context of
   * that version, and does not start it when it has none.
   *
   * @default 1
   */
  readonly contract?: number;
}
