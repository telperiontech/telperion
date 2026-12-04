import QRCode from "qrcode";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QrElement } from "./qr-element";

async function mount(markup: string): Promise<QrElement> {
  document.body.innerHTML = markup;

  const element = document.querySelector("tp-qr") as QrElement;

  await element.updateComplete;

  return element;
}

const svgOf = (element: QrElement) => element.shadowRoot!.querySelector("svg");

/** Waits for the lazily loaded encoder to draw the code. */
async function drawn(element: QrElement): Promise<SVGSVGElement> {
  await vi.waitFor(() => expect(svgOf(element)).not.toBeNull());

  return svgOf(element)!;
}

/** The dark modules a path covers, as `"x,y"` keys. */
function darkModules(path: string): Set<string> {
  return new Set(
    [...path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)].flatMap(([, x, y, run]) =>
      Array.from({ length: Number(run) }, (_, offset) => `${Number(x) + offset},${y}`),
    ),
  );
}

/** The dark modules of the reference matrix, as `"x,y"` keys. */
function expectedModules(value: string, errorCorrectionLevel: "L" | "M" | "Q" | "H"): Set<string> {
  const { modules } = QRCode.create(value, { errorCorrectionLevel });
  const indices = Array.from({ length: modules.size }, (_, index) => index);

  return new Set(indices.flatMap(y => indices.filter(x => modules.get(y, x)).map(x => `${x},${y}`)));
}

const LINK = "https://example.com/demo?pair=abc123";

describe("<tp-qr>", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("registers the custom element", () => {
    expect(customElements.get("tp-qr")).toBe(QrElement);
  });

  it("draws nothing for an empty value", async () => {
    const element = await mount(`<tp-qr></tp-qr>`);

    expect(svgOf(element)).toBeNull();
  });

  it("draws the matrix as one crisp path", async () => {
    const element = await mount(`<tp-qr value="${LINK}"></tp-qr>`);
    const svg = await drawn(element);
    const paths = svg.querySelectorAll("path");
    const d = paths[0].getAttribute("d")!;

    expect(paths).toHaveLength(1);
    expect(svg.getAttribute("shape-rendering")).toBe("crispEdges");
    // The top-left finder pattern starts with a run of 7 dark modules.
    expect(d.startsWith("M0 0h7v1h-7z")).toBe(true);
    expect(darkModules(d)).toEqual(expectedModules(LINK, "M"));
  });

  it("sizes the viewBox from the module count and the margin", async () => {
    const size = QRCode.create(LINK, { errorCorrectionLevel: "M" }).modules.size;
    const element = await mount(`<tp-qr value="${LINK}"></tp-qr>`);
    const svg = await drawn(element);

    expect(svg.getAttribute("viewBox")).toBe(`-4 -4 ${size + 8} ${size + 8}`);
    expect(svg.querySelector("rect")!.getAttribute("width")).toBe(String(size + 8));

    element.margin = 1;
    await element.updateComplete;

    expect(svg.getAttribute("viewBox")).toBe(`-1 -1 ${size + 2} ${size + 2}`);
  });

  it("is an image named by label", async () => {
    const element = await mount(`<tp-qr value="${LINK}" label="Pairing link"></tp-qr>`);
    const svg = await drawn(element);

    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toBe("Pairing link");
    expect(svg.hasAttribute("aria-hidden")).toBe(false);
  });

  it("is hidden from assistive technology without a label", async () => {
    const element = await mount(`<tp-qr value="${LINK}"></tp-qr>`);
    const svg = await drawn(element);

    expect(svg.hasAttribute("role")).toBe(false);
    expect(svg.getAttribute("aria-hidden")).toBe("true");
  });

  it("redraws when the value and the error correction change", async () => {
    const element = await mount(`<tp-qr value="${LINK}"></tp-qr>`);
    await drawn(element);

    element.value = "otpauth://totp/Example:alice?secret=JBSWY3DPEHPK3PXP";
    element.errorCorrection = "H";
    await element.updateComplete;

    expect(darkModules(svgOf(element)!.querySelector("path")!.getAttribute("d")!)).toEqual(
      expectedModules("otpauth://totp/Example:alice?secret=JBSWY3DPEHPK3PXP", "H"),
    );

    element.value = "";
    await element.updateComplete;

    expect(svgOf(element)).toBeNull();
  });

  it("fires error and draws nothing when the value is too long for the level", async () => {
    const listener = vi.fn();
    const onError = vi.fn();
    const element = await mount(`<tp-qr error-correction="H"></tp-qr>`);

    document.addEventListener("error", listener);
    element.addEventListener("error", onError);

    // 2000 bytes fit level L (max 2953) but not H (max 1273).
    element.value = "a".repeat(2000);

    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));

    expect(onError.mock.calls[0][0]).toBeInstanceOf(CustomEvent);
    expect(onError.mock.calls[0][0].detail.error).toMatch(/too big/i);
    expect(svgOf(element)).toBeNull();
    expect(listener).not.toHaveBeenCalled();

    element.errorCorrection = "L";
    await element.updateComplete;

    expect(svgOf(element)).not.toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);

    document.removeEventListener("error", listener);
  });
});
