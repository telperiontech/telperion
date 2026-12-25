import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { placeholdersOf, readIdentity } from './addresses.mjs';
import { composeDefinition, serialize } from './compose.mjs';
import { installDependencies } from './dependencies.mjs';
import { docker, ensureNetworks, labelFilters, LABELS, quiet, words } from './docker.mjs';
import { writeEnvFiles } from './env-files.mjs';
import { DevError } from './errors.mjs';
import { exportBuilds } from './export.mjs';
import { assertExportTarget } from './export-files.mjs';
import { forwardChanges } from './forward-changes.mjs';
import { infraCommands } from './infra-commands.mjs';
import { sourcePaths } from './workspace.mjs';

function appOf(config, name) {
	if (!Object.hasOwn(config.apps, name ?? '')) {
		throw new DevError(`Unknown app "${name ?? ''}". Apps with development containers: ${Object.keys(config.apps).join(', ')}`);
	}
	return config.apps[name];
}

function assertScript(root, app, script) {
	const file = join(root, app.cwd, 'package.json');
	if (!existsSync(file) || !JSON.parse(readFileSync(file, 'utf8')).scripts?.[script]) {
		throw new DevError(`${app.cwd}/package.json has no script "${script}", which starts ${app.name}`);
	}
}

/** The ports an app publishes can be held by the same app of another checkout: say which, instead of a bind error */
async function assertNotRunningElsewhere({ root, config }, app) {
	const format = `{{.Label "${LABELS.path}"}}\t{{.Label "${LABELS.checkout}"}}`;
	const others = (await quiet('ps', ...labelFilters({ project: config.name, app: app.name }), '--format', format) ?? '')
		.split(/\r?\n/).filter(Boolean).map((line) => line.split('\t')).filter(([path]) => path !== root);
	if (others.length) {
		const [path, checkout] = others[0];
		throw new DevError(`${app.name} is running from another checkout (${checkout}, ${path}), on the same ports. Stop it there first: the "stop ${app.name}" command in that folder.`);
	}
}

/** Attaches this terminal to the container's (output, keys, Ctrl+C) until its script ends */
function attach(container) {
	const interactive = process.stdin.isTTY && process.stdout.isTTY;
	const child = spawn('docker', ['start', '--attach', ...(interactive ? ['--interactive'] : []), container], { stdio: 'inherit' });
	return new Promise((resolve) => child.once('exit', (code) => resolve(code ?? 1)));
}

/** Containers of this checkout, of the named apps or of all; found by label, so also those of an app that left the config */
const containersOf = async ({ config, checkout }, names, ...options) => (await Promise.all((names.length ? names : [undefined]).map((app) =>
	quiet('ps', '--quiet', ...options, ...labelFilters({ project: config.name, checkout, ...(app && { app }) }))))).flatMap(words);

export const commands = {
	async run(context, name, requestedScript) {
		const { root, config, packages, project } = context;
		const app = appOf(config, name);
		const script = requestedScript ?? app.script;
		assertScript(root, app, script);
		if (app.export) {
			assertExportTarget(root, app.export.to);
		}
		await Promise.all([assertNotRunningElsewhere(context, app), ensureNetworks(config, [name])]);

		// Ctrl+C reaches docker too, which passes it on to the container it runs; this process stays to clean up
		let interrupted = false;
		['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((signal) => process.on(signal, () => { interrupted = true; }));
		const container = (part) => `${project}-${name}-${part}-1`;
		try {
			const dependencies = await installDependencies(context);
			// The checkout's other apps are in the same project, not in this definition: compose must neither delete them nor
			// suggest it (`compose create` ignores this and warns, hence `up --no-start`)
			const compose = (...args) => docker(['compose', '--project-name', project, '--project-directory', root, '-f', '-', ...args], {
				stdin: serialize(composeDefinition(context, app, script, dependencies)),
				env: { COMPOSE_IGNORE_ORPHANS: 'true', COMPOSE_REMOVE_ORPHANS: 'false' },
			});
			// Containers are kept: `up` starts them, and recreates only what a changed image or configuration calls for
			await compose('up', '--detach', '--wait', `${name}-net`, `${name}-source`).catch(async (error) => {
				// Compose only says that a container ended, not why
				await docker(['logs', '--tail', '5', container('source')]).catch(() => {});
				throw error;
			});
			await compose('up', '--no-start', '--no-build', `${name}-app`);

			const stopForwarding = forwardChanges(root, sourcePaths(root, app, packages, config.shared), container('source'));
			const stopExporting = exportBuilds(context, app);
			const code = await attach(container('app'));
			stopForwarding();
			await stopExporting(code === 0);
			// 130 and 143: ended by Ctrl+C or a stop, not a failure
			process.exitCode = [130, 143].includes(code) ? 0 : code;
		} catch (error) {
			if (!interrupted) {
				throw error;
			}
		} finally {
			await commands.stop(context, name);
		}
	},

	...infraCommands,

	async env({ root, config }) {
		if (!config.envTemplates.length) {
			throw new DevError('dev-containers.json names no "envTemplates"');
		}
		const identity = readIdentity(root, config);
		console.log(`Addresses: ${identity ? `https://${identity.base}` : 'localhost'}`);
		writeEnvFiles(root, config.envTemplates, placeholdersOf(config, identity)).forEach(({ path, unset, kept }) => {
			console.log(`Wrote ${path}`);
			[['still to fill in', unset], ['kept, though not in the template', kept]].filter(([, keys]) => keys.length)
				.forEach(([what, keys]) => console.log(`  ${what}: ${keys.join(', ')}`));
		});
	},

	async stop(context, ...names) {
		names.forEach((name) => appOf(context.config, name));
		const containers = await containersOf(context, names);
		if (containers.length) {
			await quiet('stop', ...containers);
		}
	},

	async recreate(context, ...names) {
		names.forEach((name) => appOf(context.config, name));
		const { config, checkout } = context;
		const containers = await containersOf(context, names, '--all');
		if (containers.length) {
			await docker(['rm', '--force', ...containers]);
		}
		const volumes = (await Promise.all((names.length ? names : [undefined]).map((app) =>
			quiet('volume', 'ls', '--quiet', ...labelFilters({ project: config.name, checkout, ...(app && { app }) }))))).flatMap(words);
		if (volumes.length) {
			await docker(['volume', 'rm', ...volumes]);
		}
		console.log('Deleted. The next run makes them again.');
	},

	async clean({ image, config }) {
		// docker refuses to remove what a container (running or stopped) still uses, so other checkouts keep theirs
		const volumes = words(await quiet('volume', 'ls', '--quiet', '--filter', 'dangling=true', '--filter', `name=^${config.name}-dependencies-`));
		const current = await quiet('image', 'inspect', '--format', '{{.Id}}', image);
		const images = [...new Set(words(await quiet('image', 'ls', '--quiet', '--no-trunc', '--filter', 'label=dev.telperion.tool=dev-containers')))].filter((id) => id !== current);
		const removed = await Promise.all([...volumes.map((name) => ['volume', 'rm', name]), ...images.map((id) => ['image', 'rm', id])]
			.map(async (args) => await quiet(...args) !== null && args.at(-1)));
		console.log(`Removed: ${removed.filter(Boolean).join(', ') || 'nothing'}`);
	},
};
