// @vitest-environment node
import { describe, expect, it } from "vitest";

/**
 * Server-side rendering (e.g. Angular SSR/SSG) imports the app's element modules in Node, where there
 * is no DOM. Lit's `node` build brings a minimal `HTMLElement` / `customElements` shim; the entries must
 * not touch anything else of the DOM at import time.
 */
describe("importing the entries in Node", () => {
  it("runs without a DOM", () => {
    expect(typeof document).toBe("undefined");
  });

  it.each([
    ["announcer", () => import("./announcer/index")],
    ["button", () => import("./button/index")],
    ["code", () => import("./code/code-element")],
    ["code/core", () => import("./code/code-core-element")],
    ["code/cdn", () => import("./code/code-cdn-element")],
    ["copy", () => import("./copy/index")],
    ["date", () => import("./date/index")],
    ["details-set", () => import("./details-set/index")],
    ["dialog", () => import("./dialog/index")],
    ["drag-drop", () => import("./drag-drop/index")],
    ["duration", () => import("./duration/index")],
    ["fan", () => import("./fan/index")],
    ["icon", () => import("./icon/index")],
    ["mermaid", () => import("./mermaid/index")],
    ["popover", () => import("./popover/index")],
    ["portal", () => import("./portal/index")],
    ["qr", () => import("./qr/index")],
    ["range", () => import("./range/index")],
    ["router", () => import("./router/index")],
    ["select", () => import("./select/index")],
    ["root entry", () => import("./index")],
  ])("%s does not throw", async (_, load) => {
    await expect(load()).resolves.toBeDefined();
  });

  it("registers <tp-code> with the shim's registry", async () => {
    const { CodeElement } = await import("./code/code-element");

    expect(customElements.get("tp-code")).toBe(CodeElement);
  });

  it("registers <tp-portal> with the shim's registry", async () => {
    const { PortalElement } = await import("./portal/index");

    expect(customElements.get("tp-portal")).toBe(PortalElement);
  });
});
