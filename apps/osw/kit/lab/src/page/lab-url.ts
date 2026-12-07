/**
 * Where a lab frame loads from: the lab page is copied next to the remote's chunks (`lab/`), on
 * the remote's own origin.
 *
 * `__webpack_public_path__` cannot locate it: inside the shell, webpack's automatic public path
 * falls back to the page's last `<script>`, which belongs to the shell. The URL of the ES module
 * chunk this code runs in does, so `docsRemoteConfig` (`@osw/build`) tells webpack to leave
 * `import.meta.url` untouched in this file instead of inlining the source path, and not to treat
 * `new URL('lab/…', import.meta.url)` as an asset to bundle (the lab is a separate build).
 */
export class LabUrl {
	/** The lab page of the remote this code is bundled in, with `params` as its query */
	static of(params: Record<string, string> = {}): string {
		const url = new URL('lab/index.html', import.meta.url);

		url.search = new URLSearchParams(params).toString();

		return url.href;
	}
}
