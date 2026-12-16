import { PaintletClass } from './types';

/**
 * Returns the paint worklet module of a paintlet: a self-contained ES module
 * without imports that calls `registerPaint(name, worklet)`.
 *
 * `registerPaintlet` loads this source from a `blob:` URL by default. To run
 * under a Content-Security-Policy that does not allow `blob:` scripts, write
 * it to a file served from the page's own origin and pass that file's URL as
 * `moduleUrl` (the built-in paintlets ship theirs in the package's
 * `worklets/` folder).
 *
 * @example
 * ```ts
 * import { writeFile } from 'node:fs/promises';
 * import { paintletModuleSource } from '@telperion/paintlet/register';
 *
 * await writeFile('public/paintlets/my-paintlet.js', paintletModuleSource('my-paintlet', MyPaintlet));
 * ```
 */
export function paintletModuleSource(name: string, worklet: PaintletClass): string {
  return `registerPaint(${JSON.stringify(name)}, ${worklet.toString()});\n`;
}
