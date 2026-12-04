/**
 * Points webpack's public path at this remote's own origin, for the README images it bundles
 * (`src/generated/images.ts`). Inside the shell, webpack's automatic public path falls back to the
 * page's last `<script>`, which belongs to the shell, so the images would load from the shell's
 * origin. The URL of the ES module chunk this code runs in is the remote's; webpack is told to
 * leave `import.meta.url` untouched in this file (see `keepRuntimeImportMeta` in
 * webpack.config.ts). Imported first by `index.tsx`, so it runs before any module builds a URL.
 */
const chunkUrl: string = import.meta.url;

__webpack_public_path__ = chunkUrl.slice(0, chunkUrl.lastIndexOf('/') + 1);
