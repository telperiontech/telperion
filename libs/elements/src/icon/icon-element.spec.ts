import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IconElement } from "./icon-element";
import { IconSets } from "./icon-sets";
import { MaterialSymbols } from "./material-symbols-source";
import {
  clearSimpleIconsCache,
  getSimpleIconSymbolId,
  setSimpleIconsBaseUrl,
} from "./simple-icons-sprite";
import {
  clearTheSvgCache,
  getTheSvgSymbolId,
  setTheSvgBaseUrl,
} from "./thesvg-sprite";

const SAMPLE_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <title>Facebook</title>
  <path d="M12 0C5 0 0 5 0 12z" />
</svg>`;

function okResponse(text = SAMPLE_SVG): Response {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    text: () => Promise.resolve(text),
  } as unknown as Response;
}

function notFoundResponse(): Response {
  return {
    ok: false,
    status: 404,
    statusText: "Not Found",
    text: () => Promise.resolve(""),
  } as unknown as Response;
}

async function nextLoadEvent(el: IconElement): Promise<CustomEvent> {
  return new Promise((resolve, reject) => {
    el.addEventListener("tp-icon-load", (event) => resolve(event as CustomEvent), { once: true });
    el.addEventListener(
      "tp-icon-error",
      (event) => reject((event as CustomEvent).detail.error),
      { once: true },
    );
  });
}

async function nextErrorEvent(el: IconElement): Promise<CustomEvent> {
  return new Promise((resolve) => {
    el.addEventListener("tp-icon-error", (event) => resolve(event as CustomEvent), { once: true });
  });
}

describe("<tp-icon> simple-icons family", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setSimpleIconsBaseUrl("https://cdn.simpleicons.org");
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    clearSimpleIconsCache();
    fetchSpy.mockRestore();
    document.body.innerHTML = "";
  });

  it("registers the custom element", () => {
    expect(customElements.get("tp-icon")).toBe(IconElement);
  });

  it("injects a <use> reference and fires tp-icon-load", async () => {
    fetchSpy.mockResolvedValueOnce(okResponse());

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "simple-icons");
    el.setAttribute("slug", "facebook");
    document.body.appendChild(el);

    const event = await nextLoadEvent(el);

    expect(event.detail).toMatchObject({ slug: "facebook", title: "Facebook" });
    const use = el.querySelector("use");
    expect(use?.getAttribute("href")).toBe(`#${getSimpleIconSymbolId("facebook")}`);
  });

  it("auto-applies aria-label from the CDN <title> when none is set", async () => {
    fetchSpy.mockResolvedValueOnce(okResponse());

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "simple-icons");
    el.setAttribute("slug", "facebook");
    document.body.appendChild(el);

    await nextLoadEvent(el);

    expect(el.getAttribute("aria-label")).toBe("Facebook");
  });

  it("preserves an explicit aria-label", async () => {
    fetchSpy.mockResolvedValueOnce(okResponse());

    const el = document.createElement("tp-icon");
    el.setAttribute("aria-label", "Like us on Facebook");
    el.setAttribute("family", "simple-icons");
    el.setAttribute("slug", "facebook");
    document.body.appendChild(el);

    await nextLoadEvent(el);

    expect(el.getAttribute("aria-label")).toBe("Like us on Facebook");
  });

  it("flips errored=true and dispatches tp-icon-error on a failed fetch", async () => {
    fetchSpy.mockResolvedValueOnce(notFoundResponse());

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "simple-icons");
    el.setAttribute("slug", "nope");
    document.body.appendChild(el);

    const event = await nextErrorEvent(el);

    expect(event.detail.slug).toBe("nope");
    expect(el.errored).toBe(true);
    expect(el.loading).toBe(false);
    expect(el.querySelector("svg")).toBeNull();
  });

  it("ignores stale resolutions when the slug changes mid-flight", async () => {
    let resolveFirst!: (r: Response) => void;
    fetchSpy.mockImplementationOnce(
      () => new Promise<Response>((resolve) => { resolveFirst = resolve; }),
    );
    fetchSpy.mockResolvedValueOnce(okResponse(SAMPLE_SVG.replace("Facebook", "GitHub")));

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "simple-icons");
    el.setAttribute("slug", "facebook");
    document.body.appendChild(el);
    await el.updateComplete;

    el.setAttribute("slug", "github");
    const second = nextLoadEvent(el);

    // Resolve the first request after the second was issued.
    resolveFirst(okResponse());

    const event = await second;

    expect(event.detail.slug).toBe("github");
    expect(el.querySelector("use")?.getAttribute("href")).toBe(`#${getSimpleIconSymbolId("github")}`);
    expect(el.getAttribute("aria-label")).toBe("GitHub");
  });

  it("clears injected children when family switches away from simple-icons", async () => {
    fetchSpy.mockResolvedValueOnce(okResponse());

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "simple-icons");
    el.setAttribute("slug", "facebook");
    document.body.appendChild(el);
    await nextLoadEvent(el);

    el.setAttribute("family", "material");
    await el.updateComplete;

    expect(el.querySelector("svg")).toBeNull();
  });
});

const THESVG_GOOGLE_DEFAULT = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <path d="M0 0h48v48H0z" fill="#4285F4" />
</svg>`;

const THESVG_GOOGLE_MONO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="M0 0h24v24H0z" />
</svg>`;

function thesvgOk(text: string): Response {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    text: () => Promise.resolve(text),
  } as unknown as Response;
}

describe("<tp-icon> thesvg family", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setTheSvgBaseUrl("https://cdn.jsdelivr.net/gh/glincker/thesvg@main/public/icons");
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    clearTheSvgCache();
    fetchSpy.mockRestore();
    document.body.innerHTML = "";
  });

  it("injects a <use> reference and fires tp-icon-load with viewBox", async () => {
    fetchSpy.mockResolvedValueOnce(thesvgOk(THESVG_GOOGLE_DEFAULT));

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "thesvg");
    el.setAttribute("slug", "google");
    document.body.appendChild(el);

    const event = await nextLoadEvent(el);

    expect(event.detail).toMatchObject({
      slug: "google",
      variant: "default",
      viewBox: "0 0 48 48",
    });
    const use = el.querySelector("use");
    expect(use?.getAttribute("href")).toBe(`#${getTheSvgSymbolId("google", "default")}`);
  });

  it("does not auto-apply aria-label", async () => {
    fetchSpy.mockResolvedValueOnce(thesvgOk(THESVG_GOOGLE_DEFAULT));

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "thesvg");
    el.setAttribute("slug", "google");
    document.body.appendChild(el);

    await nextLoadEvent(el);

    expect(el.hasAttribute("aria-label")).toBe(false);
  });

  it("re-renders with the new symbol id when variant changes", async () => {
    fetchSpy
      .mockResolvedValueOnce(thesvgOk(THESVG_GOOGLE_DEFAULT))
      .mockResolvedValueOnce(thesvgOk(THESVG_GOOGLE_MONO));

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "thesvg");
    el.setAttribute("slug", "google");
    document.body.appendChild(el);
    await nextLoadEvent(el);

    el.setAttribute("variant", "mono");
    const second = nextLoadEvent(el);
    const event = await second;

    expect(event.detail.variant).toBe("mono");
    expect(el.querySelector("use")?.getAttribute("href")).toBe(
      `#${getTheSvgSymbolId("google", "mono")}`,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("flips errored=true and dispatches tp-icon-error on a failed fetch", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 404,
      statusText: "Not Found",
      text: () => Promise.resolve(""),
    } as unknown as Response);

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "thesvg");
    el.setAttribute("slug", "missing");
    document.body.appendChild(el);

    const event = await nextErrorEvent(el);

    expect(event.detail.slug).toBe("missing");
    expect(event.detail.variant).toBe("default");
    expect(el.errored).toBe(true);
    expect(el.loading).toBe(false);
    expect(el.querySelector("svg")).toBeNull();
  });

  it("clears injected children when family switches away from thesvg", async () => {
    fetchSpy.mockResolvedValueOnce(thesvgOk(THESVG_GOOGLE_DEFAULT));

    const el = document.createElement("tp-icon");
    el.setAttribute("family", "thesvg");
    el.setAttribute("slug", "google");
    document.body.appendChild(el);
    await nextLoadEvent(el);

    el.setAttribute("family", "material");
    await el.updateComplete;

    expect(el.querySelector("svg")).toBeNull();
  });
});

const CUSTOM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><title>Logo</title><path d="M0 0h32v16z"/></svg>`;

let customSetCounter = 0;

describe("<tp-icon> registered icon sets", () => {
  afterEach(() => {
    IconSets.clear();
    document.body.innerHTML = "";
  });

  it("renders an icon of a set registered after the element connected", async () => {
    const family = `late-${++customSetCounter}`;
    const el = document.createElement("tp-icon");
    el.setAttribute("family", family);
    el.setAttribute("slug", "logo");
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.loading).toBe(true);

    const loaded = nextLoadEvent(el);
    IconSets.register(family, { resolve: () => CUSTOM_SVG });
    const event = await loaded;

    expect(event.detail).toMatchObject({ family, slug: "logo", viewBox: "0 0 32 16", title: "Logo" });
    expect(el.querySelector("use")?.getAttribute("href")).toBe(`#${IconSets.symbolId(family, "logo")}`);
    expect(el.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 32 16");
    expect(el.getAttribute("aria-label")).toBe("Logo");
    expect(el.loading).toBe(false);
  });

  it("uses the set's default variant unless the variant attribute is set", async () => {
    const family = `variants-${++customSetCounter}`;
    const resolve = vi.fn(() => CUSTOM_SVG);
    IconSets.register(family, { resolve, defaultVariant: "regular" });

    const el = document.createElement("tp-icon");
    el.setAttribute("family", family);
    el.setAttribute("slug", "logo");
    document.body.appendChild(el);
    await nextLoadEvent(el);

    el.setAttribute("variant", "bold");
    await nextLoadEvent(el);

    expect(resolve.mock.calls).toEqual([["logo", "regular"], ["logo", "bold"]]);
  });

  it("removes the label it set when the family switches to material", async () => {
    const family = `label-${++customSetCounter}`;
    IconSets.register(family, { resolve: () => CUSTOM_SVG });

    const el = document.createElement("tp-icon");
    el.setAttribute("family", family);
    el.setAttribute("slug", "logo");
    document.body.appendChild(el);
    await nextLoadEvent(el);

    el.setAttribute("family", "material");
    await el.updateComplete;

    expect(el.hasAttribute("aria-label")).toBe(false);
    expect(el.querySelector("svg")).toBeNull();
  });
});

describe("<tp-icon> material family", () => {
  afterEach(() => {
    MaterialSymbols.reset();
    document.body.innerHTML = "";
  });

  it("asks for the font of its variant", async () => {
    MaterialSymbols.setSource({ font: variant => `/fonts/${variant}.woff2` });

    const outlined = document.createElement("tp-icon");
    outlined.textContent = "home";
    const round = document.createElement("tp-icon");
    round.setAttribute("variant", "round");
    round.textContent = "home";
    document.body.append(outlined, round);
    await Promise.all([outlined.updateComplete, round.updateComplete]);

    const variants = Array.from(document.head.querySelectorAll("[data-tp-material-symbols]"))
      .map(n => n.getAttribute("data-tp-material-symbols"));
    expect(variants.sort()).toEqual(["outlined", "round"]);
  });
});
