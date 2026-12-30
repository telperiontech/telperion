import { userEvent } from "@vitest/browser/context";

import type { MenuElement } from "../src/menu";

/** One frame and the tasks before it: the `toggle` event of a popover, its focus and its place. */
export const settled = (): Promise<void> => new Promise(resolve => setTimeout(() => requestAnimationFrame(() => resolve()), 30));

export const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

export const byId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

export const menuOf = (id = "menu"): MenuElement => byId<MenuElement>(id);

export const isOpen = (id = "menu"): boolean => menuOf(id).matches(":popover-open");

/** The id, or else the text, of what has the focus. */
export const focused = (): string => {
  const active = document.activeElement;

  return active === document.body ? "body" : active?.id || active?.textContent?.trim() || "";
};

/** Renders `markup` as the page. */
export const page = async (markup: string): Promise<void> => {
  document.body.innerHTML = markup;
  await Promise.all([...document.querySelectorAll("tp-menu")].map(menu => menu.updateComplete));
  await settled();
};

export const press = async (keys: string): Promise<void> => {
  await userEvent.keyboard(keys);
  await settled();
};

export const click = async (element: Element): Promise<void> => {
  await userEvent.click(element);
  await settled();
};

export const rightClick = async (element: Element, options: { position?: { x: number; y: number }; modifiers?: "Shift"[] } = {}): Promise<void> => {
  await userEvent.click(element, { button: "right", ...options });
  await settled();
};
