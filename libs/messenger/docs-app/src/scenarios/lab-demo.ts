/** The demos the lab frame can host; the frame's `?demo=` query picks one */
export type LabDemo = 'iframe' | 'worker';

/** Which demo a lab frame hosts: the docs page names it in the frame's URL */
export class LabDemos {
	static readonly param = 'demo';

	static fromUrl(url: URL): LabDemo {
		return url.searchParams.get(LabDemos.param) === 'worker' ? 'worker' : 'iframe';
	}
}
