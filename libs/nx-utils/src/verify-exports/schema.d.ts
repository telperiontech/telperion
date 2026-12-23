export interface VerifyExportsExecutorSchema {
  /**
   * The built package's output directory (relative to the workspace root),
   * whose JS and declaration files are scanned for subpath imports
   */
  outputPath: string;

  /**
   * npm scope whose packages must be in the workspace or installed; subpath
   * imports of workspace packages are checked whatever their scope
   *
   * Default: the scope of the project's own package name
   */
  scope?: string;
}
