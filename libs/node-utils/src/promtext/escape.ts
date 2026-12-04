/**
 * Escapes the text of a `# HELP` line: backslash and newline
 *
 * @param help The help text
 * @returns The text to write after `# HELP <name> `
 */
export function escapeHelp(help: string): string {
  return help.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
}

/**
 * Returns a label value in double quotes, with backslash, double quote and newline escaped
 *
 * ```typescript
 * import { quote } from '@telperion/node-utils/promtext';
 *
 * quote('a"b'); // '"a\\"b"'
 * ```
 *
 * @param value The label value
 */
export function quote(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}
