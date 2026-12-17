/** The `worklets` folder of this package. */
export declare const WORKLETS_DIR: string;

/**
 * Copies every worklet module (`*.js`) of `source` into `target`, creating
 * `target` if missing and overwriting files of the same name.
 *
 * @returns the names of the copied files
 */
export declare function copyWorklets(target: string, source?: string): Promise<string[]>;
