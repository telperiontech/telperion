import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import "./duration-element";

/**
 * `<tp-duration>` shows an amount of time: a fixed one, the time since a
 * moment (counting up) or the time left until one (counting down).
 */
interface Args {
  value: number;
  format: "short" | "long" | "clock";
  units: number;
  locale: string;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const LOCALES = ["", "en", "tr", "de", "fr", "ja", "ar-EG"];
const meta: Meta<Args> = {
  title: "Elements/Duration",
  component: "tp-duration",
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
  },
  argTypes: {
    value: { control: { type: "number" }, description: "Milliseconds." },
    format: { control: { type: "select" }, options: ["short", "long", "clock"] },
    units: { control: { type: "number", min: 1, max: 4 } },
    locale: { control: { type: "select" }, options: LOCALES },
  },
  args: {
    value: 200_000,
    format: "short",
    units: 2,
    locale: "",
  },
};

export default meta;

type Story = StoryObj<Args>;

/** Interactive playground. */
export const Playground: Story = {
  render: args => html`
    <tp-duration value=${args.value} format=${args.format} units=${args.units} locale=${args.locale}></tp-duration>
  `,
};

const row = (label: string, content: unknown) => html`
  <tr>
    <th style="text-align: start; font-weight: 500; padding: 0.25rem 1rem 0.25rem 0"><code>${label}</code></th>
    <td>${content}</td>
  </tr>
`;

/** The largest units first, two by default; zero units are left out. */
export const Formats: Story = {
  render: () => html`
    <table style="font-family: system-ui, sans-serif">
      ${[0, 59_600, 200_000, HOUR + 4 * MINUTE + 5 * SECOND, 25 * DAY + 15 * HOUR].map(value =>
        row(
          `value="${value}"`,
          html`<tp-duration value=${value}></tp-duration> · <tp-duration value=${value} format="long"></tp-duration> ·
            <tp-duration value=${value} format="clock"></tp-duration>`,
        ),
      )}
      ${[1, 2, 3, 4].map(units =>
        row(`units="${units}"`, html`<tp-duration value=${DAY + 2 * HOUR + 3 * MINUTE + 4 * SECOND} units=${units}></tp-duration>`),
      )}
    </table>
  `,
};

/** `since` alone counts up. */
export const CountingUp: Story = {
  render: () => html`
    <table style="font-family: system-ui, sans-serif">
      ${row("just now", html`<tp-duration .since=${Date.now()}></tp-duration>`)}
      ${row("58 s ago", html`<tp-duration .since=${Date.now() - 58 * SECOND}></tp-duration>`)}
      ${row(`format="clock"`, html`<tp-duration .since=${Date.now() - 59 * MINUTE - 55 * SECOND} format="clock"></tp-duration>`)}
      ${row(`units="4"`, html`<tp-duration .since=${Date.now() - 3 * DAY - HOUR} units="4"></tp-duration>`)}
    </table>
  `,
};

/** `until` alone counts down, stops at zero and fires `tp-duration-end` once. */
export const Countdown: Story = {
  render: () => {
    const onEnd = (event: Event) => {
      (event.currentTarget as HTMLElement).querySelector("button")!.disabled = false;
    };

    return html`
      <p style="font-family: system-ui, sans-serif" @tp-duration-end=${onEnd}>
        <button disabled>Resend the code</button>
        <tp-duration .until=${Date.now() + 10 * SECOND} format="clock"></tp-duration>
      </p>
    `;
  },
};

/** `format="long"` follows `locale` or the nearest `lang`. */
export const Localized: Story = {
  render: () => html`
    <table style="font-family: system-ui, sans-serif">
      ${["en", "tr", "de", "fr", "ja", "ar-EG"].map(lang =>
        row(`lang="${lang}"`, html`<span lang=${lang}><tp-duration value="200000" format="long"></tp-duration></span>`),
      )}
    </table>
  `,
};

/** Without a valid duration the element shows its own content. */
export const Placeholder: Story = {
  render: () => html`<p style="font-family: system-ui, sans-serif">Uptime: <tp-duration>–</tp-duration></p>`,
};
