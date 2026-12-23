import { existsSync } from 'fs';
import * as path from 'path';
import type { Plugin } from 'vite';

/**
 * The canvas engine starts its worker as `new URL('./canvas-worker.js', import.meta.url)`: the name the file has
 * in the published package, where a consumer's bundler finds it. The specs and Storybook run on the sources, so a
 * request for a `.js` file under `src/` that exists only as `.ts` is served from the `.ts`.
 */
export const tsSources = (): Plugin => {
	const sources = path.join(__dirname, 'src');
	// `/src/a.js` from the root, or `/@fs/C:/…/src/a.js` as Vite writes a worker URL
	const fileOf = (pathname: string) => path.resolve(pathname.startsWith('/@fs/') ? pathname.slice('/@fs/'.length) : path.join(__dirname, pathname));

	return {
		name: 'tpc-ts-sources',
		configureServer(server) {
			server.middlewares.use((request, _, next) => {
				const [pathname = '', query] = (request.url ?? '').split('?');
				const source = fileOf(decodeURIComponent(pathname)).replace(/\.js$/, '.ts');
				const served = pathname.endsWith('.js') && source.startsWith(sources) && existsSync(source);

				request.url = served ? [pathname.replace(/\.js$/, '.ts'), query].filter(Boolean).join('?') : request.url;
				next();
			});
		},
	};
};
