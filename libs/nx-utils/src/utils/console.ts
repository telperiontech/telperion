/**
 * Console output helpers for executors.
 *
 * {@link formatBuildError} emits a one-line, IDE-friendly representation of a
 * Rollup or general error with file:line:col prefix when available. Status
 * markers come from `terminalSymbols()` of `@telperion/node-utils/terminal`.
 */

interface NormalizedErrorParts {
  loc?: string;
  message: string;
  plugin?: string;
  frame?: string;
}

interface RollupLikeError {
  message?: string;
  loc?: { file?: string; line?: number; column?: number };
  id?: string;
  plugin?: string;
  frame?: string;
}

function normalizeError(err: unknown): NormalizedErrorParts {
  if (err == null) return { message: String(err) };

  const e = err as RollupLikeError;
  const fileRaw = e.loc?.file ?? e.id;
  const line = e.loc?.line;
  const col = e.loc?.column;
  let loc: string | undefined;

  if (fileRaw && line != null) {
    loc = col != null ? `${fileRaw}:${line}:${col}` : `${fileRaw}:${line}`;
  } else if (fileRaw) {
    loc = fileRaw;
  }

  const message = typeof e.message === 'string' ? e.message : String(err);

  return { loc, message, plugin: e.plugin, frame: e.frame };
}

/**
 * Format an error for single-line console output. Prepends the (optional) file
 * location and appends `[plugin]` when present so that editors can jump to the
 * source.
 */
export function formatBuildError(prefix: string, err: unknown): string {
  const { loc, message, plugin, frame } = normalizeError(err);
  const head = loc ? `${prefix} ${loc} ${message}` : `${prefix} ${message}`;
  const tail = plugin ? ` [${plugin}]` : '';

  return frame ? `${head}${tail}\n${frame}` : `${head}${tail}`;
}
