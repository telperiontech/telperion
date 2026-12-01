import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";

import "./dialog-element";
import type { DialogClosedBy, DialogElement } from "./dialog-element";

/**
 * `<tp-dialog>` is a modal dialog whose state is the `open` property. When the user closes it
 * (`Esc`, the backdrop with `closedby="any"`, a `form[method=dialog]` in its content) `open`
 * turns `false` and `tp-dialog-close` reports the `returnValue`.
 */
interface Args {
  closedby: DialogClosedBy;
  label: string;
}

const meta: Meta<Args> = {
  title: "Elements/Dialog",
  component: "tp-dialog",
  tags: ["autodocs"],
  argTypes: {
    closedby: {
      control: { type: "inline-radio" },
      options: ["any", "closerequest", "none"],
      description: "How the user can close the dialog.",
    },
    label: { control: "text", description: "Accessible name of the dialog." },
  },
  args: { closedby: "closerequest", label: "Delete item" },
};

export default meta;
type Story = StoryObj<Args>;

const dialogOf = (event: Event): DialogElement =>
  (event.currentTarget as HTMLElement).nextElementSibling as DialogElement;
const showResult = (event: CustomEvent<{ returnValue: string }>): void => {
  const output = (event.currentTarget as HTMLElement).nextElementSibling as HTMLOutputElement;
  output.value = `tp-dialog-close: returnValue = "${event.detail.returnValue}"`;
};
const styles = html`
  <style>
    .demo-actions {
      display: flex;
      gap: 0.5rem;
      justify-content: flex-end;
      margin-block-start: 1rem;
    }
    .demo-output {
      display: block;
      margin-block-start: 1rem;
      font: 0.875rem ui-monospace, monospace;
    }
  </style>
`;

/**
 * Confirm pattern: a `form[method=dialog]` with one button per answer. The clicked button's
 * `value` becomes `returnValue`; `Esc` closes with `""`.
 */
export const Confirm: Story = {
  render: args => html`
    ${styles}
    <button @click=${(event: Event) => (dialogOf(event).open = true)}>Delete…</button>
    <tp-dialog closedby=${args.closedby} label=${args.label} @tp-dialog-close=${showResult}>
      <form method="dialog">
        <h3 style="margin-block-start: 0">Delete this item?</h3>
        <p>This cannot be undone.</p>
        <div class="demo-actions">
          <button value="cancel">Cancel</button>
          <button value="confirm" autofocus>Delete</button>
        </div>
      </form>
    </tp-dialog>
    <output class="demo-output"></output>
  `,
};

/** `closedby="any"`: a click on the backdrop closes the dialog too. */
export const LightDismiss: Story = {
  args: { closedby: "any", label: "Details" },
  render: args => html`
    ${styles}
    <button @click=${(event: Event) => (dialogOf(event).open = true)}>Show details</button>
    <tp-dialog closedby=${args.closedby} label=${args.label} @tp-dialog-close=${showResult}>
      <p>Click outside, press Esc, or use the button.</p>
      <form method="dialog" class="demo-actions"><button value="done">Done</button></form>
    </tp-dialog>
    <output class="demo-output"></output>
  `,
};

/** A form with validation: Save closes only when the form is valid; `formnovalidate` lets Cancel close anyway. */
export const WithForm: Story = {
  args: { closedby: "none", label: "Rename" },
  render: args => html`
    ${styles}
    <button @click=${(event: Event) => (dialogOf(event).open = true)}>Rename…</button>
    <tp-dialog closedby=${args.closedby} label=${args.label} @tp-dialog-close=${showResult}>
      <form method="dialog">
        <label>Name <input name="name" required /></label>
        <div class="demo-actions">
          <button value="cancel" formnovalidate>Cancel</button>
          <button value="save">Save</button>
        </div>
      </form>
    </tp-dialog>
    <output class="demo-output"></output>
  `,
};

/** Restyled through the `--tp-dialog-*` custom properties and `::part(dialog)::backdrop`. */
export const Styled: Story = {
  render: args => html`
    ${styles}
    <style>
      tp-dialog.themed {
        --tp-dialog-background: #1f2430;
        --tp-dialog-color: #f5f6f8;
        --tp-dialog-radius: 1rem;
        --tp-dialog-max-width: 24rem;
      }
      tp-dialog.themed::part(dialog)::backdrop {
        backdrop-filter: blur(4px);
      }
    </style>
    <button @click=${(event: Event) => (dialogOf(event).open = true)}>Open</button>
    <tp-dialog class="themed" closedby=${args.closedby} label=${args.label} @tp-dialog-close=${showResult}>
      <p>Themed with CSS variables.</p>
      <form method="dialog" class="demo-actions"><button value="ok">OK</button></form>
    </tp-dialog>
    <output class="demo-output"></output>
  `,
};
