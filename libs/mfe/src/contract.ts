/**
 * What a shell hands to a remote when it mounts it
 *
 * @template C The shell's own services for its remotes (session, API addresses, navigation, …)
 */
export interface MfeProps<C = unknown> {
  /** Absolute path the remote is mounted under, e.g. `/calendar`; its router stays below it */
  readonly basePath: string;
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
}
