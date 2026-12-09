/** `os` on fetch runtimes without Node built-ins: Nest reads the platform only for shutdown signals. See {@link FetchBundling}. */
export const platform = (): string => 'browser';
