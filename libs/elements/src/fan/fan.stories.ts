import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import "./index";
import "../icon/index";
import { IconSets } from "../icon/icon-sets";
import type { SelectChangeEvent } from "../select/select-change-event";

/**
 * Theme glyphs drawn like Material Symbols: a 960 box whose viewBox starts above the origin
 * (`0 -960 960 960`). Registered once, also when Storybook reloads the module.
 */
const THEME_GLYPHS: Record<string, string> = {
  auto: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M480-120a360 360 0 1 1 0-720 360 360 0 0 1 0 720Zm0-80v-560a280 280 0 0 0 0 560Z"/></svg>`,
  light: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M480-320a160 160 0 1 1 0-320 160 160 0 0 1 0 320ZM440-800h80v120h-80zm0 520h80v120h-80zM160-520h120v80H160zm520 0h120v80H680z"/></svg>`,
  dark: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="M480-120a360 360 0 0 1-40-718 280 280 0 0 0 318 398A360 360 0 0 1 480-120Z"/></svg>`,
};

if (!IconSets.has("fan-story-theme")) IconSets.register("fan-story-theme", { resolve: slug => THEME_GLYPHS[slug] });

/** Every token of the shared palette, as `<tp-select>` and `<tp-button>` offer them. */
const COLORS: string[] = ["contrast", "primary", "secondary", "tertiary", "quaternary", "success", "danger", "warning", "neutral"];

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
      options: COLORS,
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
/** `--tp-fan-option-size`: `1fr` makes every option as large as the largest, a length sets one size. */
export const EqualOptionSizes: Story = {
  render: ({ color, shade }) => html`
    <div style="display: grid; gap: 2em; justify-items: start">
      <label>
        Plan (1fr)
        <tp-fan name="plan" value="free" color=${color} shade=${shade} style="--tp-fan-option-size: 1fr">
          <tp-option value="free">Free</tp-option>
          <tp-option value="pro">Professional</tp-option>
          <tp-option value="team">Team, with shared workspaces</tp-option>
        </tp-fan>
      </label>
      <label>
        Size (3em)
        <tp-fan name="size" value="m" color=${color} shade=${shade} style="--tp-fan-option-size: 3em">
          <tp-option value="s">S</tp-option>
          <tp-option value="m">M</tp-option>
          <tp-option value="xl">XL</tp-option>
        </tp-fan>
      </label>
      <label>
        Note (1fr on the block axis)
        <tp-fan name="note" axis="block" value="short" color=${color} shade=${shade} style="--tp-fan-option-size: 1fr">
          <tp-option value="short">Short</tp-option>
          <tp-option value="long"><div>A note</div><div>on two lines</div></tp-option>
        </tp-fan>
      </label>
    </div>
  `,
};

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

/**
 * Every palette token side by side at the current `shade`: the selected option shows how
 * `--tp-fan-selection-color` resolves for each, in the trigger and in the open strip.
 */
export const ColorPalette: Story = {
  render: ({ shade }) => html`
    <div style="display: grid; grid-template-columns: auto auto; gap: 0.5em 1em; align-items: center">
      ${COLORS.map(color => html`
        <code>${color}</code>
        <tp-fan aria-label=${`Size, ${color}`} value="m" color=${color} shade=${shade}>${sizes}</tp-fan>
      `)}
    </div>
  `,
};

/**
 * The default look, then the same fan with its variables set: a solid selection in the contrast
 * color the palette computes for `color`, square corners and a slower animation, and a custom
 * `brand` token that supplies its own `--tp-element-color`.
 */
/**
 * Icon-only options: each `<tp-option>` holds a `<tp-icon>` of a registered icon set and is named by
 * `aria-label`, not by hidden text. The closed trigger shows the icon of the selected one; screen
 * readers read the label as the value.
 */
export const IconOptions: Story = {
  render: ({ color, shade }) => html`
    <tp-fan aria-label="Theme" value="auto" color=${color} shade=${shade}>
      <tp-option value="auto" aria-label="Auto"><tp-icon family="fan-story-theme" slug="auto"></tp-icon></tp-option>
      <tp-option value="light" aria-label="Light"><tp-icon family="fan-story-theme" slug="light"></tp-icon></tp-option>
      <tp-option value="dark" aria-label="Dark"><tp-icon family="fan-story-theme" slug="dark"></tp-icon></tp-option>
    </tp-fan>
  `,
};

export const CustomLook: Story = {
  render: () => html`
    <style>
      tp-fan[color="brand"] {
        --tp-element-color: hsl(265 75% 45%);
      }
    </style>
    <div style="display: grid; gap: 1em; justify-items: start">
      <tp-fan aria-label="Default" value="m">${sizes}</tp-fan>
      <tp-fan
        aria-label="Solid"
        color="primary"
        value="m"
        style="--tp-fan-selection-percent: 100%; --tp-fan-selection-contrast-color: var(--tp-calc-contrast-color); --tp-fan-radius: 0; --tp-fan-duration: 600ms">
        ${sizes}
      </tp-fan>
      <tp-fan aria-label="Brand" color="brand" value="m">${sizes}</tp-fan>
    </div>
  `,
};
