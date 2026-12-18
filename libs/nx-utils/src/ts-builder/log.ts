import { relative } from 'node:path';

import { terminalSymbols } from '@telperion/node-utils/terminal';

import { formatBuildError } from '../utils/console';

const PREFIX = '[ts-builder]';

/** The executor's console output, all under one prefix. */
export const log = {
  info: (message: string): void => console.log(`${PREFIX} ${message}`),
  ok: (message: string): void => console.log(`${PREFIX} ${terminalSymbols().ok} ${message}`),
  warn: (message: string): void => console.warn(`${PREFIX} ${message}`),
  fail: (message: string): void => console.error(`${PREFIX} ${terminalSymbols().fail} ${message}`),
  error: (err: unknown): void => console.error(formatBuildError(PREFIX, err)),
  /** A path relative to the workspace root, for log lines. */
  path: (workspaceRoot: string, path: string): string => relative(workspaceRoot, path) || path,
};
