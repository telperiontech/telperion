declare module '*.css';

/** Guide pages: the raw markdown (`asset/source`, see webpack.config.ts) */
declare module '*.md' {
	const source: string;
	export default source;
}
