import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import "./qr-element";

/**
 * `<tp-qr>` draws a QR code for `value` as one crisp SVG path. Its width comes from CSS; the
 * `qrcode` encoder loads on the first non-empty value.
 */
interface Args {
  value: string;
  label: string;
  errorCorrection: "L" | "M" | "Q" | "H";
  margin: number;
  width: string;
}

const meta: Meta<Args> = {
  title: "Elements/QR",
  component: "tp-qr",
  tags: ["autodocs"],
  argTypes: {
    value: { control: "text", description: "The text to encode." },
    label: { control: "text", description: "Accessible name." },
    errorCorrection: { control: "inline-radio", options: ["L", "M", "Q", "H"], description: "Error correction level." },
    margin: { control: { type: "number", min: 0, max: 8 }, description: "Quiet zone, in modules." },
    width: { control: "text", description: "CSS width of the host." },
  },
  args: { value: "https://example.com/demo?pair=abc123", label: "Pairing link", errorCorrection: "M", margin: 4, width: "12rem" },
  render: args => html`
    <tp-qr
      value=${args.value}
      label=${args.label}
      error-correction=${args.errorCorrection}
      margin=${args.margin}
      style="width: ${args.width}"
    ></tp-qr>
  `,
};

export default meta;
type Story = StoryObj<Args>;

/** A link, at the default error correction level `M`. */
export const Link: Story = {};

/** An authenticator (TOTP) setup URL at level `H`. */
export const Totp: Story = {
  args: {
    value: "otpauth://totp/Example:alice@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example",
    label: "Authenticator setup code",
    errorCorrection: "H",
  },
};

/** Colors come from `--tp-qr-color` and `--tp-qr-background`; keep dark on light for scanners. */
export const Colored: Story = {
  render: args => html`
    <tp-qr value=${args.value} label=${args.label} style="width: 12rem; --tp-qr-color: #1d3b6b; --tp-qr-background: #f4f7fb"></tp-qr>
  `,
};
