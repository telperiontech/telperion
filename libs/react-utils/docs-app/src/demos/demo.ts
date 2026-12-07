/** The live demos: each runs in a lab frame, `lab/index.html?demo=<name>` */
export type DemoName = 'observable' | 'previous' | 'interval' | 'debounce' | 'fetch' | 'auth' | 'storage' | 'form';

/** Which demo a lab frame runs: the docs page names it in the frame's URL */
export class Demo {
	static readonly #param = 'demo';

	/** The query of a lab frame that runs `name` */
	static params(name: DemoName): Record<string, string> {
		return { [Demo.#param]: name };
	}

	/** The demo a lab frame's URL names; the docs page only builds URLs with {@link Demo.params} */
	static fromUrl(url: URL): DemoName {
		return url.searchParams.get(Demo.#param) as DemoName;
	}
}
