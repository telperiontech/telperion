type DomGlobalName = "Node" | "Element" | "HTMLElement" | "DragEvent" | "Image" | "MutationObserver";

/**
 * A DOM class by its global name, or an empty stand-in class where the
 * environment has none.
 *
 * Server-side rendering (e.g. Angular SSR/SSG) imports the element modules in
 * Node, which has no DOM. Code that extends a DOM class, reads from its
 * prototype or constructs it at import time would throw there. Reading the
 * class through this helper lets the modules load: the stand-in ignores its
 * constructor arguments, its prototype simply lacks the DOM methods, and
 * nothing renders the elements on the server to call them.
 */
export function domGlobal<K extends DomGlobalName>(name: K): (typeof globalThis)[K] {
  return ((globalThis as Partial<typeof globalThis>)[name] ?? class {}) as (typeof globalThis)[K];
}
