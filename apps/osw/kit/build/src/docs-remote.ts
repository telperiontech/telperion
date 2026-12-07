import type { Configuration } from 'webpack';
import { composePlugins, withNx } from '@nx/webpack';
import { withReact } from '@nx/react';
import { withModuleFederation } from '@nx/module-federation/webpack';
import { configureDevServer } from './dev';
import { keepLabUrl } from './lab';
import { oswShared } from './shared-libraries';
import { configureExtensions, configureWarnings, overrideMiniCssPluginOptions, overrideTsCompilerOptions } from './webpack-utils';

type Customize = (config: Configuration) => void;

/**
 * Webpack config of an osw docs remote: a React app exposing `./Docs` (`src/Docs/index.tsx`)
 * as an ES module remote, with its CSS injected at runtime. `customize` steps run last.
 */
export function docsRemoteConfig(name: string, ...customize: Customize[]) {
	return composePlugins(
		withNx({ extractCss: false }),
		withReact({ generateIndexHtml: false }),
		withModuleFederation(
			{
				name,
				shared: oswShared,
				exposes: { './Docs': './src/Docs/index.tsx' },
			},
			{ dts: false, library: { type: 'module' } },
		),
		(config) => {
			// Ignore source map warnings from 3rd party libraries
			configureWarnings(config);

			// Resolve react and typescript extensions
			configureExtensions(config, ['.ts', '.tsx', '.js', '.jsx', '.json']);

			// CSS is injected via JS at runtime, so the remote ships its own styles with it
			overrideMiniCssPluginOptions(config, { runtime: false });

			// Override TypeScript compiler options for modern JavaScript output
			overrideTsCompilerOptions(config);

			// Served as https://<remote>.<base> through the frp-gate tunnel (HMR socket, host checks)
			configureDevServer(config, name.replace(/^osw\//, ''));

			// A lab frame's URL (`@osw/lab/page`) resolves next to the remote's own chunk
			keepLabUrl(config);

			customize.forEach((step) => step(config));

			return config;
		},
	);
}
