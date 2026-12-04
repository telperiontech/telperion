/** Anchor id of an example file or a config path (`targets.<name>` → `targets-name`). React-free */
export const exampleId = (path: string) =>
	path
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** Anchor id of a config type's section on the config keys page */
export const configId = (path: string) => (path ? `key-${exampleId(path)}` : 'top-level');

/** Anchor id of an API route (`POST runs/{id}/cancel` → `post-runs-id-cancel`) */
export const routeId = (method: string, path: string) => exampleId(`${method} ${path}`);
