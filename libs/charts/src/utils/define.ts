/** Defines a custom element once, and nowhere without a custom element registry (a server) */
export function define(name: string, constructor: CustomElementConstructor): void {
  if (globalThis.customElements && !customElements.get(name)) customElements.define(name, constructor);
}
