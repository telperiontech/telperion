import { parse } from 'path';

/**
 * Replaces `<path>`, `<fileName>` and `<fileExt>` in the command with the path of the file, its name
 * and its extension (without the dot). Only the last dot starts the extension, so `a.min.css` is
 * named `a.min` with the extension `css`.
 */
export function globCommandParser(command: string, path: string): string {
  const { name, ext } = parse(path);

  return command
    .replace(/<fileName>/gi, name)
    .replace(/<path>/gi, path)
    .replace(/<fileExt>/gi, ext.slice(1));
}
