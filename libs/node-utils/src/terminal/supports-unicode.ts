/** Where {@link supportsUnicode} reads the terminal from; both default to the current process */
export interface TerminalEnvironment {
  /**
   * Environment variables to read
   *
   * @default process.env
   */
  env?: NodeJS.ProcessEnv;
  /**
   * Operating system
   *
   * @default process.platform
   */
  platform?: NodeJS.Platform;
}

/**
 * #### Supports Unicode
 *
 * Whether the terminal can render Unicode glyphs such as `✓`. Everywhere but Windows it can; on Windows only a UTF-8
 * output code page (PowerShell 7 reports it in `OutputEncoding`) or Windows Terminal (`WT_SESSION`) renders them,
 * while the classic console shows mojibake such as `Γ£ô`.
 *
 * `FORCE_ASCII=1` or `NO_UNICODE=1` turns Unicode off (e.g. for CI logs that strip it) and `FORCE_UNICODE=1` turns
 * it on, before any other check.
 *
 * ```typescript
 * import { supportsUnicode } from '@telperion/node-utils/terminal';
 *
 * const bullet = supportsUnicode() ? '•' : '*';
 *
 * supportsUnicode({ platform: 'win32', env: {} }); // false
 * ```
 *
 * @param environment Environment variables and platform to read, by default those of this process
 * @returns `true` when Unicode glyphs render
 */
export function supportsUnicode({ env = process.env, platform = process.platform }: TerminalEnvironment = {}): boolean {
  const forcedAscii = env['FORCE_ASCII'] === '1' || env['NO_UNICODE'] === '1';
  const forcedUnicode = env['FORCE_UNICODE'] === '1';
  const utf8CodePage = (env['OutputEncoding'] ?? '').toLowerCase().includes('utf');
  const windowsTerminal = Boolean(env['WT_SESSION']);

  return !forcedAscii && (forcedUnicode || platform !== 'win32' || utf8CodePage || windowsTerminal);
}
