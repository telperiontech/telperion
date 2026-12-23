import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * A page can load the package more than once: micro frontends bring their own copies. The first copy
 * registers a tag, the next ones leave it alone instead of throwing.
 */
describe("registering the elements", () => {
  it("does not throw when a second copy of the package loads", async () => {
    const first = await import("./index");

    vi.resetModules();
    const second = await import("./index");

    expect(second.DetailsSetElement).not.toBe(first.DetailsSetElement);
    expect(customElements.get("tp-details-set")).toBe(first.DetailsSetElement);
  });

  /**
   * Lit's decorator defines a tag without looking whether it exists. Angular's build also drops a class
   * it decorates when it takes the module for one without side effects, but keeps a guarded `define`.
   */
  it("never uses Lit's @customElement", () => {
    const decorated = (readdirSync(__dirname, { recursive: true }) as string[])
      .filter(file => file.endsWith(".ts") && !/\.(spec|stories)\.ts$/.test(file))
      .filter(file => /^\s*@customElement\(/m.test(readFileSync(join(__dirname, file), "utf8")));

    expect(decorated).toEqual([]);
  });
});
