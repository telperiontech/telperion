import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The main checkout: the parent of git's common folder (`<main>/.git`). Without git, this one. */
function mainCheckout(root) {
	try {
		return dirname(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
	} catch {
		return root;
	}
}

/** A git-ignored file of this checkout. A worktree starts without such files, so the main checkout's stands in; or undefined. */
export const localFile = (root, path) => [root, mainCheckout(root)].map((folder) => join(folder, path)).find((file) => existsSync(file));
