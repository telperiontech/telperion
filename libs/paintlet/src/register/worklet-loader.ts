import { paintletModuleSource } from './module-source';
import { PaintletClass } from './types';

/**
 * Name of the `<meta>` element that declares where a page serves the
 * paintlets' worklet files: `<meta name="tp-paintlet-worklets" content="/paintlets/">`.
 */
export const WORKLETS_META_NAME = 'tp-paintlet-worklets';

/**
 * A worklet module URL and how to release it once the worklet has loaded it.
 */
interface WorkletModule {
  readonly url: string;
  release(): void;
}

/**
 * Loads a paintlet into the paint worklet scope under `name`, from `moduleUrl`
 * when given, else from `<name>.js` in the folder declared by the
 * `tp-paintlet-worklets` meta element, else from a `blob:` URL holding the
 * serialized class.
 */
export async function loadPaintWorklet(
  paintWorklet: Worklet,
  name: string,
  worklet: PaintletClass,
  moduleUrl: string | URL | undefined = declaredModuleUrl(name),
): Promise<void> {
  const module = moduleUrl ? fileModule(moduleUrl) : blobModule(paintletModuleSource(name, worklet));

  try {
    await paintWorklet.addModule(module.url);
  } finally {
    module.release();
  }
}

/**
 * `<name>.js` inside the folder named by the `tp-paintlet-worklets` meta
 * element, resolved against the document's base URL.
 */
function declaredModuleUrl(name: string): URL | undefined {
  const folder = document.querySelector<HTMLMetaElement>(`meta[name="${WORKLETS_META_NAME}"]`)?.content;

  return folder ? new URL(`${name}.js`, new URL(folder, document.baseURI)) : undefined;
}

function fileModule(url: string | URL): WorkletModule {
  return { url: String(url), release: () => undefined };
}

function blobModule(source: string): WorkletModule {
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));

  return { url, release: () => URL.revokeObjectURL(url) };
}
