/**
 * The matrix builder of the `qrcode` package, without its renderers. The
 * package entry also pulls in the PNG/file renderers (`fs`, `zlib`, `pngjs`),
 * which bundlers that ignore the `browser` field fail to resolve.
 */
declare module "qrcode/lib/core/qrcode.js" {
  export { create } from "qrcode";
}
