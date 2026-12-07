import type { Configuration } from 'webpack';
import { composePlugins, withNx, withWeb } from '@nx/webpack';
import { skipWorkspaceLicense } from '../licenses';
import { configureSwcForLit } from '../swc';
import { configureWarnings, overrideTsCompilerOptions } from '../webpack-utils';

type Customize = (config: Configuration) => void;

/**
 * Webpack config of a docs remote's lab page (`build/lab`, see `@osw/lab`), and of the workers
 * and Service Worker it starts.
 *
 * A plain web build, outside module federation: the page is standalone and runs on the remote's
 * own origin, so its storage, workers and Service Worker never touch the shell's origin.
 * `build/app` copies the output into the remote under `lab/`, which is also the Service Worker's
 * scope. Legacy decorators (messenger's `@Listen`) and React's JSX for the labs that render with
 * it. `customize` steps run last.
 */
export function labConfig(...customize: Customize[]) {
	return composePlugins(withNx({}), withWeb(), (config) => {
		configureWarnings(config);
		overrideTsCompilerOptions(config);
		configureSwcForLit(config, { react: true });
		skipWorkspaceLicense(config);

		customize.forEach((step) => step(config));

		return config;
	});
}
