/** The live demos that run in a lab frame, `lab/index.html?demo=<name>&frame=<label>` */
export type DemoName = 'indexed-db' | 'storage';

/** Which demo a lab frame runs, and the label it shows: the docs page names both in the frame's URL */
export class Demo {
	static readonly #demo = 'demo';
	static readonly #frame = 'frame';

	/** The query of a lab frame that runs `name`, labelled `frame` (e.g. `A` when the page opens it twice) */
	static params(name: DemoName, frame = ''): Record<string, string> {
		return { [Demo.#demo]: name, [Demo.#frame]: frame };
	}

	/** The demo a lab frame's URL names; the docs page only builds URLs with {@link Demo.params} */
	static fromUrl(url: URL): { name: DemoName; frame: string } {
		return { name: url.searchParams.get(Demo.#demo) as DemoName, frame: url.searchParams.get(Demo.#frame) ?? '' };
	}
}
