import { composePlugins, withNx, withWeb } from '@nx/webpack';
import { configureSwcForLit, configureWarnings, overrideTsCompilerOptions, skipWorkspaceLicense } from '@osw/build';

/**
 * The lab page the live demos run in (see src/lab/bootstrap.ts).
 *
 * A plain web build, outside module federation: the page is standalone and runs on the remote's
 * own origin, so its worker and channels never touch the shell's origin. `build/app` copies the
 * output into the remote under `lab/`.
 */
export default composePlugins(withNx({}), withWeb(), (config) => {
	configureWarnings(config);
	overrideTsCompilerOptions(config);
	// Legacy (`experimentalDecorators`) decorators, as messenger's `@Request` and `@Listen` are
	configureSwcForLit(config);
	skipWorkspaceLicense(config);

	return config;
});
