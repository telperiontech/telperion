/** `node:net` as the lab bundles it: `./net.ts` (see webpack.lab.config.ts), the one function node-utils imports */
declare module 'node:net' {
	export function isIP(input: string): 0 | 4 | 6;
}
