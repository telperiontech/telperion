import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import "./range-element";

/**
 * `<tp-range>` is a form-associated slider. Press anywhere on the track and drag, or use the arrow keys,
 * Page Up / Page Down and Home / End. Its parts (`track`, `progress`, `thumb`) and `--tp-range-fill` style it.
 */
interface Args {
  min: number;
  max: number;
  step: number;
  value: number;
  disabled: boolean;
}

const meta: Meta<Args> = {
  title: "Elements/Range",
  component: "tp-range",
  tags: ["autodocs"],
  argTypes: {
    min: { control: "number" },
    max: { control: "number" },
    step: { control: "number" },
    value: { control: "number" },
    disabled: { control: "boolean" },
  },
  args: { min: 0, max: 100, step: 1, value: 40, disabled: false },
  render: args => html`
    <label>
      Volume
      <tp-range min=${args.min} max=${args.max} step=${args.step} value=${args.value} ?disabled=${args.disabled}
        @input=${(event: Event) => ((event.target as HTMLElement).nextElementSibling!.textContent = String((event.target as HTMLInputElement).value))}
      ></tp-range><output>${args.value}</output>
    </label>
  `,
};

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};

/** Decimal steps stay exact: 0.3, not 0.30000000000000004. */
export const Decimals: Story = { args: { min: 0, max: 1, step: 0.1, value: 0.3 } };

/** Styled through its parts; the track's gradient follows `--tp-range-fill`. */
export const Styled: Story = {
  render: () => html`
    <style>
      .fancy { inline-size: 16em; --tp-range-thumb-size: 1.5em; --tp-range-track-size: 0.6em; }
      .fancy::part(track) { background: linear-gradient(to right, #f59e0b var(--tp-range-fill), #e5e7eb var(--tp-range-fill)); }
      .fancy::part(progress) { background: none; }
      .fancy::part(thumb) { background: white; border: 3px solid #f59e0b; }
    </style>
    <tp-range class="fancy" aria-label="Brightness" value="70"></tp-range>
  `,
};

/** In a form: submitted under its name, restored by reset. */
export const InAForm: Story = {
  render: () => html`
    <form @submit=${(event: SubmitEvent) => {
      event.preventDefault();
      (event.target as HTMLFormElement).querySelector("output")!.textContent = JSON.stringify(Object.fromEntries(new FormData(event.target as HTMLFormElement)));
    }}>
      <label>Opacity <tp-range name="opacity" min="0" max="1" step="0.05" value="0.8"></tp-range></label>
      <button>Submit</button> <button type="reset">Reset</button>
      <output></output>
    </form>
  `,
};
