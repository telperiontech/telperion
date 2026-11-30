import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import "./copy-element";

/**
 * `<tp-copy>` copies `value` to the clipboard. Its inner button has no look of its own and fills
 * the host, so the host is styled like any element; after a copy the icon turns into a check and
 * `copied` is set for `duration` ms.
 */
interface Args {
  value: string;
  label: string;
  text: string;
  duration: number;
  disabled: boolean;
}

const meta: Meta<Args> = {
  title: "Elements/Copy",
  component: "tp-copy",
  tags: ["autodocs"],
  argTypes: {
    value: { control: "text", description: "The text to copy." },
    label: { control: "text", description: "Accessible name before copying." },
    text: { control: "text", description: "Visible label (default slot)." },
    duration: { control: { type: "number", min: 100, step: 100 }, description: "Copied state, in ms." },
    disabled: { control: "boolean" },
  },
  args: { value: "pnpm add @telperion/elements", label: "Copy", text: "", duration: 2000, disabled: false },
  render: args => html`
    <tp-copy value=${args.value} label=${args.label} duration=${args.duration} ?disabled=${args.disabled}>${args.text}</tp-copy>
  `,
};

export default meta;
type Story = StoryObj<Args>;

/** Icon only: the accessible name comes from `label`. */
export const IconOnly: Story = {};

/** With a visible label in the default slot. */
export const WithLabel: Story = { args: { text: "Copy" } };

/** Styled through the host; `[copied]` styles the success state. */
export const Styled: Story = {
  render: () => html`
    <style>
      .pill {
        padding: 0.4em 0.9em;
        border: 1px solid #c8ccd4;
        border-radius: 999px;
        font: 500 0.875rem system-ui;
      }
      .pill[copied] {
        border-color: #2e9d5b;
      }
    </style>
    <code>bcn_c6fivnep…</code>
    <tp-copy class="pill" value="bcn_c6fivnepexample">Copy token</tp-copy>
  `,
};
