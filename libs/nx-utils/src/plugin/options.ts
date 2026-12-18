/**
 * Options of the publish plugin, as given in nx.json
 */
export interface PublishPluginOptions {
  /** Tag that marks a project as an npm package; `publish:npm` by default */
  tag?: string;
  /** Target whose `outputPath` option is the folder that gets published; `build` by default */
  buildTarget?: string;
  /** Project-relative files copied into the output when they exist; README.md, LICENSE and LICENSE.md by default */
  files?: string[];
}

export const DEFAULT_PUBLISH_PLUGIN_OPTIONS: Required<PublishPluginOptions> = {
  tag: 'publish:npm',
  buildTarget: 'build',
  files: ['README.md', 'LICENSE', 'LICENSE.md'],
};

/**
 * Fills the options nx.json leaves out with the defaults
 */
export function publishPluginOptions(options: PublishPluginOptions | undefined): Required<PublishPluginOptions> {
  return { ...DEFAULT_PUBLISH_PLUGIN_OPTIONS, ...options };
}
