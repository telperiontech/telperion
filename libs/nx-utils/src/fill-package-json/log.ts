const PREFIX = '[fill-package-json]';

/** The executor's console output, all under one prefix. */
export const log = {
  info: (message: string): void => console.log(`${PREFIX} ${message}`),
  warn: (message: string): void => console.warn(`${PREFIX} ${message}`),
  error: (err: unknown): void => console.error(`${PREFIX} ${err instanceof Error ? err.message : String(err)}`),
};
