import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import "./announcer-element";
import type { AnnouncerElement } from "./announcer-element";

/**
 * `<tp-announcer>` is a polite live region: each announcement is a new node that screen readers read out,
 * also the same text again. Shown here with `visible`, so the text is on screen too.
 */
interface Args {
  text: string;
  visible: boolean;
}

const meta: Meta<Args> = {
  title: "Elements/Announcer",
  component: "tp-announcer",
  tags: ["autodocs"],
  argTypes: {
    text: { control: "text", description: "What the button announces." },
    visible: { control: "boolean", description: "Shows the text on screen too." },
  },
  args: { text: "Saved", visible: true },
  render: args => html`
    <button
      @click=${(event: Event) =>
        ((event.target as HTMLElement).nextElementSibling as AnnouncerElement).announce(args.text)}
    >Announce</button>
    <tp-announcer ?visible=${args.visible}></tp-announcer>
  `,
};

export default meta;
type Story = StoryObj<Args>;

/** Each click says the text again, though it does not change. */
export const Repeats: Story = {};

/** Hidden: only screen readers hear it. */
export const Hidden: Story = { args: { visible: false } };
