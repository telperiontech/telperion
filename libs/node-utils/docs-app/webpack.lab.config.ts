import { join } from 'node:path';
import type { Configuration } from 'webpack';
import { NormalModuleReplacementPlugin } from 'webpack';
import { labConfig, singleFileWorker } from '@osw/build';

/**
 * node-utils without Node: the demos import only modules that run on web APIs, but `EnvField` reaches
 * `isIP` of `node:net` through `HostAllowlist`, so `net` resolves to a stand-in. webpack reads the
 * `node:` scheme before aliases, so it is stripped first.
 */
function nodeStandIns(config: Configuration): void {
	config.plugins = [
		...(config.plugins ?? []),
		new NormalModuleReplacementPlugin(/^node:/, (resource) => (resource.request = resource.request.slice('node:'.length))),
	];
	config.resolve = {
		...config.resolve,
		alias: {
			...(config.resolve?.alias as Record<string, string | false>),
			net: join(__dirname, 'src/lab/server/node/net.ts'),
		},
	};
}

/** `build/lab` of the node-utils remote: the shared lab config, plus the Node built-ins the demos reach */
export default labConfig(nodeStandIns, singleFileWorker);
