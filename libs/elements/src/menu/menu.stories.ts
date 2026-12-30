import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import { menuStoryStyles } from "../../testing/menu-story-styles";
import "./index";

const meta: Meta = {
  title: "Elements/Menu",
  component: "tp-menu",
  tags: ["autodocs"],
};

export default meta;

type Story = StoryObj;

/** Links and buttons are its items. Try the arrow keys, letters, Home, End and Escape. */
export const FromAButton: Story = {
  render: () => html`
    ${menuStoryStyles}
    <div class="menu-demo">
      <button id="story-more">More</button>
      <tp-menu target="#story-more">
        <a href="#settings">Settings</a>
        <button>Rename…</button>
        <button>Duplicate</button>
        <hr />
        <button disabled>Archive</button>
        <button>Delete…</button>
      </tp-menu>
    </div>
  `,
};

/** Without `target` and `context`, the first button of the parent element opens it. */
export const FromItsParent: Story = {
  render: () => html`
    ${menuStoryStyles}
    <div class="menu-demo">
      <button>Account</button>
      <tp-menu>
        <p>alice@example.com</p>
        <button>Profile</button>
        <button>Sign out</button>
      </tp-menu>
    </div>
  `,
};

/**
 * One menu for all rows, by right click (a long press under a finger, Shift+F10 on the keyboard) and from
 * each row's button. `<tp-menu-context-data>` shows which row it is for.
 */
export const OneMenuForEveryRow: Story = {
  render: () => html`
    ${menuStoryStyles}
    <div class="menu-demo">
      <ul class="rows">
        ${["Invoice", "Meeting notes", "Roadmap"].map(title => html`
          <li class="row" data-title=${title}>
            ${title} <button class="row-more" aria-haspopup="menu" aria-label="More for ${title}">⋯</button>
          </li>
        `)}
      </ul>
      <tp-menu context=".row" target=".row-more">
        <p><tp-menu-context-data name="title"></tp-menu-context-data></p>
        <button>Open</button>
        <button>Rename…</button>
        <button>Delete <tp-menu-context-data name="title"></tp-menu-context-data>…</button>
      </tp-menu>
    </div>
  `,
};

/** A menu in a menu opens to the side; on a narrow screen it lies over its parent. */
export const Submenu: Story = {
  render: () => html`
    ${menuStoryStyles}
    <div class="menu-demo">
      <button id="story-task">Task</button>
      <tp-menu target="#story-task">
        <button>Open</button>
        <button id="story-move">Move to</button>
        <tp-menu target="#story-move">
          <button>To do</button>
          <button>In progress</button>
          <button>Done</button>
        </tp-menu>
        <button>Delete…</button>
      </tp-menu>
    </div>
  `,
};

const flip = ({ currentTarget }: Event): void => {
  const item = currentTarget as HTMLElement;

  item.setAttribute("aria-checked", String(item.getAttribute("aria-checked") !== "true"));
};

/** Checkboxes keep the menu open, as does `data-keep-open`; the app changes `aria-checked`. */
export const Checkboxes: Story = {
  render: () => html`
    ${menuStoryStyles}
    <div class="menu-demo">
      <button id="story-columns">Columns</button>
      <tp-menu target="#story-columns">
        <button role="menuitemcheckbox" aria-checked="true" @click=${flip}>Status</button>
        <button role="menuitemcheckbox" aria-checked="false" @click=${flip}>Assignee</button>
        <button role="menuitemcheckbox" aria-checked="true" @click=${flip}>Due date</button>
        <hr />
        <button>Reset</button>
      </tp-menu>
    </div>
  `,
};
