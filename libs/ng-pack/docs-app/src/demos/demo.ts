/** The live demos: each runs in a lab frame, `lab/index.html?demo=<name>` */
export type DemoName = 'storage' | 'fetch' | 'http' | 'sse' | 'forms' | 'templates' | 'media' | 'iframe';

/** Every page the lab renders: the demos, and the page the iframe demo frames */
export type LabPage = DemoName | 'framed';

/** Which page a lab frame runs: the docs page (or a demo framing another page) names it in the frame's URL */
export class Demo {
	static readonly #param = 'demo';

	/** The query of a lab frame that runs `name` */
	static params(name: LabPage): Record<string, string> {
		return { [Demo.#param]: name };
	}

	/** The page a lab frame's URL names; frames are only built with {@link Demo.params} */
	static fromUrl(url: URL): LabPage {
		return url.searchParams.get(Demo.#param) as LabPage;
	}
}
