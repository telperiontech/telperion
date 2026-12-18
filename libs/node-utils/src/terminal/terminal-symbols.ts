import { supportsUnicode, type TerminalEnvironment } from './supports-unicode';

/** Status markers for console output, from {@link terminalSymbols} */
export interface TerminalSymbols {
  /** Success: `✓` or `[OK]` */
  readonly ok: string;
  /** Failure: `✗` or `[FAIL]` */
  readonly fail: string;
  /** Warning: `⚠` or `[WARN]` */
  readonly warn: string;
  /** Information: `ℹ` or `[INFO]` */
  readonly info: string;
}

/** The Unicode markers */
export const UNICODE_SYMBOLS: TerminalSymbols = Object.freeze({ ok: '✓', fail: '✗', warn: '⚠', info: 'ℹ' });

/** The ASCII markers, for terminals that cannot render Unicode */
export const ASCII_SYMBOLS: TerminalSymbols = Object.freeze({ ok: '[OK]', fail: '[FAIL]', warn: '[WARN]', info: '[INFO]' });

/**
 * #### Terminal Symbols
 *
 * Status markers for console output: {@link UNICODE_SYMBOLS} (`✓ ✗ ⚠ ℹ`) when the terminal renders Unicode,
 * {@link ASCII_SYMBOLS} (`[OK] [FAIL] [WARN] [INFO]`) otherwise, as {@link supportsUnicode} decides. Avoids the
 * `Γ£ô`/`Γ£ù` mojibake of the classic Windows console in build logs.
 *
 * ```typescript
 * import { terminalSymbols } from '@telperion/node-utils/terminal';
 *
 * const { ok, fail } = terminalSymbols();
 *
 * console.log(`${ok} built 12 files`);
 * console.error(`${fail} src/main.ts:3:7 Unexpected token`);
 * ```
 *
 * @param environment Environment variables and platform to read, by default those of this process
 * @returns The markers this terminal can render
 */
export function terminalSymbols(environment?: TerminalEnvironment): TerminalSymbols {
  return supportsUnicode(environment) ? UNICODE_SYMBOLS : ASCII_SYMBOLS;
}
