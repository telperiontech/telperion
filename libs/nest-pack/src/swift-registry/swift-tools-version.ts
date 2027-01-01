/**
 * The tools versions of manifests. They are compared in full: `6`, `6.0` and `6.0.0` are the same.
 *
 * Internal to this entry point: not exported.
 */
export class SwiftToolsVersion {
  static readonly #VERSION = /^\d{1,9}(?:\.\d{1,9}){0,2}$/;
  static readonly #FILE = /^Package@swift-(.+)\.swift$/;

  /**
   * @param text A tools version, e.g. `5.9`
   * @returns It in full, e.g. `5.9.0`, or `undefined` for anything else
   */
  static of(text: string): string | undefined {
    return SwiftToolsVersion.#VERSION.test(text) ? [...text.split('.').map(Number), 0, 0].slice(0, 3).join('.') : undefined;
  }

  /**
   * @param file The name of a file, e.g. `Package@swift-5.9.swift`
   * @returns The tools version the manifest is for, in full, or `undefined` for `Package.swift` and other files
   */
  static ofFile(file: string): string | undefined {
    return SwiftToolsVersion.of(SwiftToolsVersion.#FILE.exec(file)?.[1] ?? '');
  }
}
