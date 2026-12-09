import { afterEach, describe, expect, it } from "vitest";

import { CodeElement } from "./code-element";

/**
 * Server-rendered HTML (Angular SSR/SSG, any HTML renderer) writes elements, attributes and text, not
 * custom element properties: `<tp-code>` reads its source from its light DOM, so the code is in the
 * HTML before any script runs, and renders once the element upgrades.
 */

/** Parses `markup` the way a page from the server arrives: inert, not upgraded yet. */
function serverRendered(markup: string): Element {
  const parsed = new DOMParser().parseFromString(`<body>${markup}</body>`, "text/html");

  return parsed.querySelector("tp-code")!;
}

/** Puts a server-rendered `<tp-code>` into the page, where it upgrades. */
async function upgrade(element: Element): Promise<CodeElement> {
  document.body.append(document.adoptNode(element));

  const code = document.querySelector("tp-code") as CodeElement;

  await code.updateComplete;
  await code.highlightComplete;
  await code.updateComplete;

  return code;
}

const rendered = (element: CodeElement) => element.shadowRoot!.querySelector("code")!.textContent;

describe("<tp-code> from server-rendered HTML", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("carries the code as text before it upgrades", () => {
    const element = serverRendered(`<tp-code variant="block" language="ts">const user: Promise&lt;User&gt; = load();</tp-code>`);

    expect(element).not.toBeInstanceOf(CodeElement);
    expect(element.textContent).toBe("const user: Promise<User> = load();");
  });

  it("renders the text content once it upgrades", async () => {
    const element = await upgrade(
      serverRendered(`<tp-code variant="block" language="ts">const user: Promise&lt;User&gt; = load();</tp-code>`),
    );

    expect(element).toBeInstanceOf(CodeElement);
    expect(element.source).toBe("const user: Promise<User> = load();");
    expect(rendered(element)).toBe("const user: Promise<User> = load();");
  });

  it("does not show the code twice: the light DOM is not slotted", async () => {
    const element = await upgrade(serverRendered(`<tp-code variant="block" language="sh">pnpm install</tp-code>`));

    expect(element.shadowRoot!.querySelector("slot")).toBeNull();
    expect(element.textContent).toBe("pnpm install");
    expect(rendered(element)).toBe("pnpm install");
  });

  it("reads the code from a <pre> child, which keeps its layout before the upgrade", async () => {
    const element = await upgrade(
      serverRendered(`<tp-code variant="block" language="ts" copyable><pre>if (ok) {\n  done();\n}</pre></tp-code>`),
    );

    expect(element.source).toBe("if (ok) {\n  done();\n}");
    expect(Array.from(element.shadowRoot!.querySelectorAll(".line"), line => line.textContent)).toEqual([
      "if (ok) {",
      "  done();",
      "}",
    ]);
  });

  it("follows the text when a framework changes it after hydration", async () => {
    const element = await upgrade(serverRendered(`<tp-code language="sh">pnpm install</tp-code>`));

    element.firstChild!.textContent = "pnpm build";
    await new Promise(resolve => setTimeout(resolve, 0));
    await element.updateComplete;
    await element.highlightComplete;
    await element.updateComplete;

    expect(rendered(element)).toBe("pnpm build");
  });
});
