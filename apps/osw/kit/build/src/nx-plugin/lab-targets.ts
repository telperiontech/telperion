import type { TargetConfiguration } from '@nx/devkit';
import { webpackConfigurations } from './webpack-configurations';

/** How a remote's lab page is built: tagged `lab:<builder>`, `webpack` without a tag */
export type LabBuilder = 'webpack' | 'angular';

/** A remote's lab page (`@osw/lab`) */
export interface LabPage {
	/** Nx project name of the remote */
	name: string;
	/** Workspace-relative project root */
	root: string;
	/** Workspace-relative entry, `src/lab/main.ts[x]` */
	main: string;
	/** Workspace-relative entry of the lab's Service Worker, when it has one */
	server?: string;
}

/**
 * Build targets of lab pages, by builder; `serve` watches each of them and `build/app` waits for
 * them. Both write the page to `dist/<name>-lab`, which `build/app` copies into the remote under `lab/`.
 */
export class LabTargets {
	static readonly #builders: readonly LabBuilder[] = ['webpack', 'angular'];

	static readonly #byBuilder: Record<LabBuilder, (lab: LabPage) => Record<string, TargetConfiguration>> = {
		// A webpack lab bundles its Service Worker itself, from `register(new URL(…, import.meta.url))`
		webpack: (lab) => ({ 'build/lab': LabTargets.#webpackLab(lab) }),
		// Angular's builder bundles no Service Worker: it is built next to the lab and copied in
		angular: (lab) => ({ ...LabTargets.#servers(lab), 'build/lab': LabTargets.#angularLab(lab) }),
	};

	/** The builder a project's tags name */
	static builderOf(tags: readonly string[]): LabBuilder {
		return LabTargets.#builders.find((builder) => tags.includes(`lab:${builder}`)) ?? 'webpack';
	}

	static of(builder: LabBuilder, lab: LabPage): Record<string, TargetConfiguration> {
		return LabTargets.#byBuilder[builder](lab);
	}

	/**
	 * A plain web build outside module federation, from `src/lab/main.ts[x]` and
	 * `src/lab/index.html`, type-checked with `tsconfig.lab.json`
	 */
	static #webpackLab({ name, root, main }: LabPage): TargetConfiguration {
		return {
			executor: '@nx/webpack:webpack',
			outputs: ['{options.outputPath}'],
			defaultConfiguration: 'production',
			options: {
				compiler: 'swc',
				outputPath: `dist/${name}-lab`,
				index: `${root}/src/lab/index.html`,
				baseHref: './',
				main,
				tsConfig: `${root}/tsconfig.lab.json`,
				webpackConfig: 'apps/osw/kit/build/webpack.lab.config.ts',
			},
			configurations: webpackConfigurations,
		};
	}

	/**
	 * An Angular application outside module federation (AOT, zoneless), from `src/lab/main.ts` and
	 * `src/lab/index.html`, type-checked with `tsconfig.lab.json`; its Service Worker is copied in
	 * as `service-worker.js`, next to the page
	 */
	static #angularLab(lab: LabPage): TargetConfiguration {
		const { name, root, main } = lab;
		const servers = Object.keys(LabTargets.#servers(lab));

		return {
			executor: '@angular/build:application',
			outputs: ['{options.outputPath.base}'],
			defaultConfiguration: 'production',
			dependsOn: servers,
			options: {
				outputPath: { base: `dist/${name}-lab`, browser: '' },
				index: `${root}/src/lab/index.html`,
				browser: main,
				baseHref: './',
				tsConfig: `${root}/tsconfig.lab.json`,
				assets: servers.map(() => ({ input: `dist/${name}-lab-server`, glob: '**/*', output: '/' })),
			},
			configurations: {
				development: { optimization: false, extractLicenses: false, sourceMap: true },
				production: { outputHashing: 'all' },
			},
		};
	}

	/** The lab's Service Worker, when it has one: one unhashed `service-worker.js`, type-checked with `tsconfig.server.json` */
	static #servers({ name, root, server }: LabPage): Record<string, TargetConfiguration> {
		return Object.fromEntries(
			(server ? [server] : []).map((main) => [
				'build/lab-server',
				{
					executor: '@nx/webpack:webpack',
					outputs: ['{options.outputPath}'],
					defaultConfiguration: 'production',
					options: {
						compiler: 'swc',
						outputPath: `dist/${name}-lab-server`,
						main,
						outputFileName: 'service-worker.js',
						runtimeChunk: false,
						tsConfig: `${root}/tsconfig.server.json`,
						webpackConfig: 'apps/osw/kit/build/webpack.lab.config.ts',
					},
					configurations: {
						development: { ...webpackConfigurations.development, vendorChunk: false },
						production: { ...webpackConfigurations.production, outputHashing: 'none' },
					},
				},
			]),
		);
	}
}
