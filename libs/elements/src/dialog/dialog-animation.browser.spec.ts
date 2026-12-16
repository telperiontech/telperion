import { afterEach, describe, expect, it } from "vitest";

import "./dialog-element";

import type { DialogElement } from "./dialog-element";
import { dialogStyles } from "./styles";

describe("<tp-dialog> animation", () => {
  const setup = async (style = ""): Promise<DialogElement> => {
    document.body.innerHTML = `<tp-dialog style="${style}"><p>Hello</p></tp-dialog>`;

    const el = document.querySelector("tp-dialog") as DialogElement;
    await el.updateComplete;

    return el;
  };
  const nativeDialog = (el: DialogElement): HTMLDialogElement => el.shadowRoot!.querySelector("dialog")!;
  const transitions = (dialog: HTMLDialogElement): string[] =>
    dialog
      .getAnimations()
      .filter((animation): animation is CSSTransition => animation instanceof CSSTransition)
      .map(transition => transition.transitionProperty)
      .sort();
  const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("fades in and grows from the start scale when it opens", async () => {
    const el = await setup("--tp-dialog-duration: 300ms; --tp-dialog-start-scale: 0.5");

    el.open = true;
    await el.updateComplete;

    const dialog = nativeDialog(el);

    expect(transitions(dialog)).toEqual(expect.arrayContaining(["opacity", "scale"]));
    expect(Number(getComputedStyle(dialog).opacity)).toBeLessThan(1);
    expect(Number(getComputedStyle(dialog).scale)).toBeLessThan(1);
  });

  it("ends open at full opacity and scale", async () => {
    const el = await setup("--tp-dialog-duration: 1ms");

    el.open = true;
    await el.updateComplete;
    await wait(50);

    const style = getComputedStyle(nativeDialog(el));

    expect(style.opacity).toBe("1");
    expect(style.scale).toBe("1");
  });

  it("stays shown while it fades out, then hides", async () => {
    const el = await setup("--tp-dialog-duration: 200ms");

    el.open = true;
    await el.updateComplete;
    await wait(250);

    el.open = false;
    await el.updateComplete;

    const dialog = nativeDialog(el);

    expect(dialog.open).toBe(false);
    expect(getComputedStyle(dialog).display).toBe("block");
    expect(transitions(dialog)).toEqual(expect.arrayContaining(["display", "opacity"]));

    await wait(300);
    expect(getComputedStyle(dialog).display).toBe("none");
  });

  it("takes its timing and shape from custom properties", async () => {
    const el = await setup(
      "--tp-dialog-duration: 400ms; --tp-dialog-easing: linear; --tp-dialog-clip-path: circle(50%)",
    );
    const style = getComputedStyle(nativeDialog(el));

    expect(style.transitionDuration.split(", ")[0]).toBe("0.4s");
    expect(style.transitionTimingFunction.split(", ")[0]).toBe("linear");
    expect(style.clipPath).toBe("circle(50%)");
  });

  it("does not grow with prefers-reduced-motion, only fades", () => {
    const media = [...dialogStyles.styleSheet!.cssRules].find(
      (rule): rule is CSSMediaRule => rule instanceof CSSMediaRule && rule.conditionText.includes("prefers-reduced-motion"),
    );
    const host = [...media!.cssRules].find((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText === ":host");

    expect(media!.conditionText).toBe("(prefers-reduced-motion: reduce)");
    expect(host!.style.getPropertyValue("--tp-dialog-start-scale-used").trim()).toBe("1");
  });
});
