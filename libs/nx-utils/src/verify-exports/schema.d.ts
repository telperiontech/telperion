export interface VerifyExportsExecutorSchema {
  /**
   * The built package's output directory (relative to the workspace root),
   * whose JS and declaration files are scanned for subpath imports
   */
  outputPath: string;

  /**
   * npm scope of the workspace packages to check
   *
   * Default: @telperion
   */
  scope?: string;
}
