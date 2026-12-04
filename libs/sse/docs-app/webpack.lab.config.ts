import { composePlugins, withNx, withWeb } from '@nx/webpack';
import { configureSwcForLit, configureWarnings, overrideTsCompilerOptions, skipWorkspaceLicense } from '@osw/build';

/**
 * The lab page the live demos run in (see src/lab/bootstrap.ts), and the Service Worker it
 * registers as its event stream server (src/lab/server).
 *
 * A plain web build, outside module federation: the page is standalone and runs on the remote's
 * own origin, so its Service Worker never touches the shell's origin. `build/app` copies the
 * output into the remote under `lab/`, which is also the Service Worker's scope.
 */
export default composePlugins(withNx({}), withWeb(), (config) => {
	configureWarnings(config);
	overrideTsCompilerOptions(config);
	// Legacy (`experimentalDecorators`) decorators, as messenger's `@Listen` is
	configureSwcForLit(config);
	skipWorkspaceLicense(config);

	return config;
});
