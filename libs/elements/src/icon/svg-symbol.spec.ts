import { describe, expect, it } from "vitest";

import { SvgSymbol } from "./svg-symbol";

describe("SvgSymbol.parse", () => {
  it("drops scripts, foreign content and event handlers", () => {
    const { symbol } = SvgSymbol.parse(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
        <script>alert(1)</script>
        <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
        <path d="M0 0z" onclick="alert(1)" onload="alert(2)" />
      </svg>`,
      "s",
    );

    expect(symbol.querySelector("script")).toBeNull();
    expect(symbol.querySelector("foreignObject")).toBeNull();

    const path = symbol.querySelector("path")!;
    expect(path.hasAttribute("onclick")).toBe(false);
    expect(path.hasAttribute("onload")).toBe(false);
    expect(path.getAttribute("d")).toBe("M0 0z");
  });

  it("keeps internal and raster data links, drops the rest", () => {
    const { symbol } = SvgSymbol.parse(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
        <path id="p" d="M0 0z" />
        <use href="#p" />
        <use xlink:href="https://evil.example.com/x.svg#p" />
        <image href="data:image/png;base64,AAAA" />
        <image href="data:image/svg+xml;base64,AAAA" />
        <a href="javascript:alert(1)"><path d="M1 1z" /></a>
      </svg>`,
      "s",
    );
    const [internal, external] = Array.from(symbol.querySelectorAll("use"));
    expect(internal.getAttribute("href")).toBe("#s-p");
    expect(external.getAttributeNS("http://www.w3.org/1999/xlink", "href")).toBeNull();

    const [png, svg] = Array.from(symbol.querySelectorAll("image"));
    expect(png.getAttribute("href")).toBe("data:image/png;base64,AAAA");
    expect(svg.hasAttribute("href")).toBe(false);
    expect(symbol.querySelector("a")!.hasAttribute("href")).toBe(false);
  });

  it("synthesises a viewBox from width and height and reads the title", () => {
    const parsed = SvgSymbol.parse(
      `<svg xmlns="http://www.w3.org/2000/svg" width="603px" height="182"><title> Amazon </title></svg>`,
      "s",
    );

    expect(parsed.viewBox).toBe("0 0 603 182");
    expect(parsed.title).toBe("Amazon");
  });

  it("throws for markup that is not an SVG document", () => {
    expect(() => SvgSymbol.parse("<svg", "s")).toThrow(/Failed to parse/);
    expect(() => SvgSymbol.parse(`<html xmlns="http://www.w3.org/1999/xhtml"/>`, "s")).toThrow(/No <svg> root/);
  });
});
