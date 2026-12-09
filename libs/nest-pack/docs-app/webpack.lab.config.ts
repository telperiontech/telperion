import type { Configuration, RuleSetRule } from 'webpack';
import { resolve } from 'node:path';
import { NormalModuleReplacementPlugin, ProvidePlugin } from 'webpack';
import { labConfig } from '@osw/build';
import { FetchBundling } from '@telperion/nest-pack/fetch/node';

/** Optional packages the demos use: `ValidationPipe` of the DTO guide's demo */
const usedPackages = ['class-validator', 'class-transformer'];
/**
 * Left out although imported: class-validator's `IsPhoneNumber` needs libphonenumber-js (about 200 KB
 * minified); no demo uses it
 */
const unusedPackages = ['libphonenumber-js'];

/**
 * Nest without Node built-ins: each built-in Nest imports resolves to its stand-in, and the packages
 * Nest loads only when used stay out, but for {@link usedPackages}. webpack reads the `node:` scheme
 * before aliases, so it is stripped first.
 */
function nestOnFetch(config: Configuration): void {
	config.plugins = [
		...(config.plugins ?? []),
		new NormalModuleReplacementPlugin(/^node:/, (resource) => (resource.request = resource.request.slice('node:'.length))),
		// Node's globals: `ValidationPipe` reads `Buffer`
		new ProvidePlugin({ Buffer: [resolve(__dirname, 'src/lab/server/node/buffer.ts'), 'Buffer'] }),
	];
	config.resolve = {
		...config.resolve,
		alias: {
			...(config.resolve?.alias as Record<string, string | false>),
			...FetchBundling.nodeShims,
			...Object.fromEntries(
				[...FetchBundling.optionalPackages.filter((name) => !usedPackages.includes(name)), ...unusedPackages].map((name) => [name, false]),
			),
		},
	};
	// Nest's loaders of optional packages require by expression; the packages it needs are bundled eagerly
	config.ignoreWarnings = [...(config.ignoreWarnings ?? []), { module: /[\\/]@nestjs[\\/](common|core)[\\/]/, message: /Critical dependency/ }];
}

/**
 * A Service Worker is one file: it may not `import()` (Nest's optional packages would be lazy
 * chunks), and a classic one may not `import` a chunk shared with the page
 */
function singleFileWorker(config: Configuration): void {
	config.module = {
		...config.module,
		parser: {
			...config.module?.parser,
			javascript: { ...config.module?.parser?.['javascript'], dynamicImportMode: 'eager' },
		},
	};
	config.optimization = { ...config.optimization, splitChunks: false, runtimeChunk: false };
}

/** Nest's dependency injection reads constructor types from `design:paramtypes` */
function decoratorMetadata(config: Configuration): void {
	(config.module?.rules ?? [])
		.map((rule) => rule as RuleSetRule & { loader?: string; options?: { jsc: { transform: Record<string, unknown> } } })
		.filter((rule) => rule?.loader?.includes('swc-loader'))
		.forEach((rule) => (rule.options!.jsc.transform['decoratorMetadata'] = true));
}

/** `build/lab` of the nest-pack remote: the shared lab config, plus what Nest needs in a Service Worker */
export default labConfig(nestOnFetch, singleFileWorker, decoratorMetadata);
