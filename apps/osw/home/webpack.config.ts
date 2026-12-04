import { composePlugins, withNx } from '@nx/webpack';
import { withReact } from '@nx/react';
import { withModuleFederation } from '@nx/module-federation/webpack';
import { configureDevServer, configureExtensions, configureWarnings, oswShared, overrideMiniCssPluginOptions, overrideTsCompilerOptions } from '@osw/build';

export default composePlugins(
  withNx({extractCss: false}),
  withReact({generateIndexHtml: false}),
  withModuleFederation({
    name: 'osw/home',
    // Bundles its own copy of the stateless kits (@osw/react, @osw/docs), like the docs remotes
    shared: oswShared,
    exposes: {
      './Home': './src/Home/index.tsx',
    },
  }, {
    dts: false,
    library: { type: 'module' }
  }),
  (config, ctx) => {
    // Ignore source map warnings from 3rd party libraries
    configureWarnings(config);

    // Resolve react and typescript extensions
    configureExtensions(config, ['.ts', '.tsx', '.js', '.jsx', '.json', '.scss']);

    // Disable emitting CSS files for Module Federation builds
    // as CSS is injected via JS at runtime
    overrideMiniCssPluginOptions(config, {runtime: false});

    // Override TypeScript compiler options for modern JavaScript output
    overrideTsCompilerOptions(config);

    // Served as https://home.<base> through the frp-gate tunnel (HMR socket, host checks)
    configureDevServer(config, 'home');

    return config;
  }
);
