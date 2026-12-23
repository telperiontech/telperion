import { afterEach, describe, expect, it, vi } from "vitest";

import "./button.element";

import type { ButtonElement } from "./button.element";

/** Every case runs on a native `<button>` too, which is the behaviour `<tp-button>` has to have. */
describe.each(["button", "tp-button"])("activation of <%s>", tag => {
  interface Fixture {
    form: HTMLFormElement;
    button: ButtonElement;
    submits: () => number;
  }

  const setup = async (attributes = `type="submit"`, wrap = (markup: string) => markup): Promise<Fixture> => {
    document.body.innerHTML = `<form>${wrap(`<${tag} id="button" ${attributes}><span>Go</span></${tag}>`)}</form>`;

    const form = document.querySelector("form")!;
    const button = document.getElementById("button") as ButtonElement;
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    await button.updateComplete;
    form.addEventListener("submit", onSubmit);

    return { form, button, submits: () => onSubmit.mock.calls.length };
  };
  const nextTask = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 10));

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("submits after every click listener, in the same task", async () => {
    const { form, button, submits } = await setup();
    const seen: number[] = [];
    [button, form, document, window].forEach(target => target.addEventListener("click", () => seen.push(submits()), { once: true }));

    button.click();

    expect(seen).toEqual([0, 0, 0, 0]);
    expect(submits()).toBe(1);
  });

  it.each<[string, (fixture: Fixture) => EventTarget]>([
    ["the button", ({ button }) => button],
    ["the content", ({ button }) => button.querySelector("span")!],
    ["an ancestor", ({ form }) => form],
    ["the window", () => window],
  ])("submits nothing when a click listener on %s calls preventDefault()", async (_, target) => {
    const fixture = await setup();
    target(fixture).addEventListener("click", event => event.preventDefault(), { once: true });

    fixture.button.querySelector("span")!.click();
    await nextTask();

    expect(fixture.submits()).toBe(0);
  });

  it("resets nothing when the click is cancelled", async () => {
    const { form, button } = await setup(`type="reset"`);
    const onReset = vi.fn();
    form.addEventListener("reset", onReset);

    button.addEventListener("click", event => event.preventDefault(), { once: true });
    button.click();
    await nextTask();
    expect(onReset).not.toHaveBeenCalled();

    button.click();
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it.each(["stopPropagation", "stopImmediatePropagation"] as const)("still submits once after %s()", async stop => {
    const { button, submits } = await setup();
    button.addEventListener("click", event => event[stop]());

    button.click();
    await nextTask();

    expect(submits()).toBe(1);
  });

  it("submits for a click that does not bubble", async () => {
    const { button, submits } = await setup();

    button.dispatchEvent(new MouseEvent("click", { cancelable: true }));
    await nextTask();

    expect(submits()).toBe(1);
  });

  it("follows what the click listeners change: disabled, the type and the form", async () => {
    const changes: ((button: ButtonElement) => void)[] = [
      button => (button.disabled = true),
      button => (button.type = "button"),
      button => button.remove(),
    ];

    for (const change of changes) {
      const { button, submits } = await setup();
      button.addEventListener("click", () => change(button));

      button.click();
      await nextTask();

      expect(submits()).toBe(0);
    }
  });

  it("does nothing inside a disabled fieldset, and works again when it is enabled", async () => {
    const { form, button, submits } = await setup(undefined, markup => `<fieldset disabled>${markup}</fieldset>`);
    const onClick = vi.fn();
    button.addEventListener("click", onClick);

    button.click();
    button.querySelector("span")!.click();
    await nextTask();
    expect(submits()).toBe(0);

    form.querySelector("fieldset")!.disabled = false;
    await button.updateComplete;
    button.click();

    expect(submits()).toBe(1);
    expect(onClick).toHaveBeenCalled();
  });
});

describe("<tp-button> keyboard activation", () => {
  const setup = async (attributes = ""): Promise<{ button: ButtonElement; clicks: () => number }> => {
    document.body.innerHTML = `<tp-button ${attributes}>Go</tp-button><button>Other</button>`;

    const button = document.querySelector("tp-button")!;
    const onClick = vi.fn();
    await button.updateComplete;
    button.addEventListener("click", onClick);
    button.focus();

    return { button, clicks: () => onClick.mock.calls.length };
  };
  const send = (target: Element, type: string, key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
    const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);

    return event;
  };

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("clicks when Space is released, once however long it is held", async () => {
    const { button, clicks } = await setup();

    send(button, "keydown", " ");
    send(button, "keydown", " ", { repeat: true });
    expect(clicks()).toBe(0);

    send(button, "keyup", " ");
    expect(clicks()).toBe(1);

    send(button, "keyup", " ");
    expect(clicks()).toBe(1);
  });

  it("clicks when Enter is pressed", async () => {
    const { button, clicks } = await setup();

    send(button, "keydown", "Enter");
    send(button, "keyup", "Enter");

    expect(clicks()).toBe(1);
  });

  it("clicks for a quick press of Space whose keydown a listener stops", async () => {
    const { button, clicks } = await setup();
    button.addEventListener("keydown", event => event.stopPropagation());

    send(button, "keydown", " ");
    send(button, "keyup", " ");

    expect(clicks()).toBe(1);
  });

  it("keeps the rest of an Enter press from the element the click moves the focus to", async () => {
    const { button } = await setup();
    const prevented: boolean[] = [];
    button.addEventListener("keydown", event => button.addEventListener("click", () => prevented.push(event.defaultPrevented)));

    send(button, "keydown", "Enter");

    expect(prevented).toEqual([true]);
  });

  it("does not click when the focus leaves before Space is released", async () => {
    const { button, clicks } = await setup();

    send(button, "keydown", " ");
    document.querySelector("button")!.focus();
    button.focus();
    send(button, "keyup", " ");

    expect(clicks()).toBe(0);
  });

  it.each([["keydown", " "], ["keyup", " "], ["keydown", "Enter"]])("does not click when a listener cancels the %s of '%s'", async (type, key) => {
    const { button, clicks } = await setup();
    document.body.addEventListener(type, event => event.preventDefault(), { once: true });

    send(button, "keydown", key);
    send(button, "keyup", key);
    await new Promise(resolve => setTimeout(resolve, 10));

    expect(clicks()).toBe(0);
  });

  it("keeps Space from scrolling the page", async () => {
    const { button } = await setup();

    expect(send(button, "keypress", " ").defaultPrevented).toBe(true);
  });

  it("ignores the keys while disabled", async () => {
    const { button, clicks } = await setup("disabled");

    send(button, "keydown", "Enter");
    send(button, "keydown", " ");
    send(button, "keyup", " ");

    expect(clicks()).toBe(0);
  });
});

describe("<tp-button> in a disabled fieldset", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("looks disabled, leaves the tab order and returns with the fieldset", async () => {
    document.body.innerHTML = `
      <fieldset disabled><tp-button id="in">Go</tp-button></fieldset>
      <tp-button id="own" disabled>Go</tp-button>
    `;

    const button = document.getElementById("in") as ButtonElement;
    const own = document.getElementById("own") as ButtonElement;
    const styleOf = (el: Element): string[] => {
      const { backgroundColor, color, cursor, pointerEvents } = getComputedStyle(el);

      return [backgroundColor, color, cursor, pointerEvents];
    };
    [button, own].forEach(el => (el.style.transition = "none"));
    await Promise.all([button.updateComplete, own.updateComplete]);

    expect(button.disabled).toBe(false);
    expect(button.getAttribute("tabindex")).toBe("-1");
    expect(styleOf(button)).toEqual(styleOf(own));

    document.querySelector("fieldset")!.disabled = false;
    await button.updateComplete;

    expect(button.getAttribute("tabindex")).toBe("0");
    expect(styleOf(button)).not.toEqual(styleOf(own));
  });
});
