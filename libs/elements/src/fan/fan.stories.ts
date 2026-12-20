import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import "./index";
import type { SelectChangeEvent } from "../select/select-change-event";

interface FanArgs {
  color: string;
  shade: number;
}

const meta: Meta<FanArgs> = {
  title: "Elements/Fan",
  component: "tp-fan",
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
  },
  argTypes: {
    color: {
      control: { type: "select" },
      options: ["contrast", "primary", "secondary", "success", "danger", "warning", "neutral"],
      description: "Shade-mixer palette token used for the selection tint.",
    },
    shade: {
      control: { type: "range", min: 0, max: 1000, step: 50 },
      description: "Lightens (<500) or darkens (>500) the resolved color.",
    },
  },
  args: {
    color: "primary",
    shade: 500,
  },
};

export default meta;

type Story = StoryObj<FanArgs>;

const sizes = html`
  <tp-option value="xs">XS</tp-option>
  <tp-option value="s">S</tp-option>
  <tp-option value="m">M</tp-option>
  <tp-option value="l">L</tp-option>
  <tp-option value="xl">XL</tp-option>
`;

/** Closed, it shows the selected option; opened, the others spread out around it. */
export const Default: Story = {
  render: ({ color, shade }) => html`
    <label>
      Size
      <tp-fan name="size" value="m" color=${color} shade=${shade}>${sizes}</tp-fan>
    </label>
  `,
};

/**
 * Options of different sizes: the trigger takes the size of the selected one and animates to the
 * next, while the strip folds onto it (also when the layout moves the trigger as it resizes).
 */
export const OptionsOfDifferentSizes: Story = {
  render: ({ color, shade }) => html`
    <div style="display: grid; gap: 2em; justify-items: start">
      <label>
        Plan
        <tp-fan name="plan" value="free" color=${color} shade=${shade}>
          <tp-option value="free">Free</tp-option>
          <tp-option value="pro">Professional</tp-option>
          <tp-option value="team">Team, with shared workspaces</tp-option>
        </tp-fan>
        after the fan
      </label>
      <label dir="rtl">
        خطة
        <tp-fan name="plan-rtl" value="free" color=${color} shade=${shade}>
          <tp-option value="free">مجاني</tp-option>
          <tp-option value="pro">احترافي</tp-option>
          <tp-option value="team">فريق مع مساحات عمل مشتركة</tp-option>
        </tp-fan>
      </label>
      <label>
        Note
        <tp-fan name="note" axis="block" value="short" color=${color} shade=${shade}>
          <tp-option value="short">Short</tp-option>
          <tp-option value="long"><div>A note</div><div>on two lines</div></tp-option>
          <tp-option value="none">—</tp-option>
        </tp-fan>
      </label>
    </div>
  `,
};

/** `axis="block"` stacks the options. */
export const Block: Story = {
  render: ({ color, shade }) => html`
    <tp-fan aria-label="Priority" axis="block" value="normal" color=${color} shade=${shade}>
      <tp-option value="low">Low</tp-option>
      <tp-option value="normal">Normal</tp-option>
      <tp-option value="high">High</tp-option>
      <tp-option value="urgent">Urgent</tp-option>
    </tp-fan>
  `,
};

/** Without a `value`, the first enabled option is selected. */
export const FirstOptionByDefault: Story = {
  render: ({ color, shade }) => html`
    <tp-fan aria-label="Plan" color=${color} shade=${shade}>
      <tp-option value="free" disabled>Free</tp-option>
      <tp-option value="pro">Pro</tp-option>
      <tp-option value="team">Team</tp-option>
    </tp-fan>
  `,
};

/** Near an edge of the viewport, the open strip slides along until it fits. */
export const NearTheEdges: Story = {
  parameters: { layout: "fullscreen" },
  render: ({ color, shade }) => html`
    <div style="display: flex; justify-content: space-between; padding: 1em;">
      <tp-fan aria-label="Left" value="xl" color=${color} shade=${shade}>${sizes}</tp-fan>
      <tp-fan aria-label="Right" value="xs" color=${color} shade=${shade}>${sizes}</tp-fan>
    </div>
  `,
};

/** The `inline` axis follows the direction: right to left here. */
export const RightToLeft: Story = {
  render: ({ color, shade }) => html`
    <div dir="rtl">
      <tp-fan aria-label="Size" value="m" color=${color} shade=${shade}>${sizes}</tp-fan>
    </div>
  `,
};

/** Without any option, the trigger is empty and disabled; the `empty` slot can say why. */
export const Empty: Story = {
  render: () => html`
    <tp-fan aria-label="Size">
      <span slot="empty">No sizes</span>
    </tp-fan>
  `,
};

/** In a form: submitted under its `name`, reset to its initial value, and `change` on each pick. */
export const InAForm: Story = {
  render: ({ color, shade }) => html`
    <form
      @submit=${(event: SubmitEvent) => {
        event.preventDefault();

        const output = (event.currentTarget as HTMLFormElement).querySelector("output")!;
        output.value = JSON.stringify(Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement)));
      }}
      @change=${(event: SelectChangeEvent) => console.log("change", event.value, event.userInitiated)}
      style="display: grid; gap: 0.5em; justify-items: start;">
      <tp-fan name="size" value="s" color=${color} shade=${shade} aria-label="Size">${sizes}</tp-fan>
      <div><button>Submit</button> <button type="reset">Reset</button></div>
      <output></output>
    </form>
  `,
};
