import { css } from "lit";

export const dialogStyles = css`
  :host {
    display: contents;
  }

  dialog {
    box-sizing: border-box;
    max-inline-size: min(var(--tp-dialog-max-width, 32rem), calc(100vw - 2rem));
    max-block-size: calc(100dvh - 2rem);
    padding: var(--tp-dialog-padding, 1.5rem);
    border: var(--tp-dialog-border, 0);
    border-radius: var(--tp-dialog-radius, 0.5rem);
    background: var(--tp-dialog-background, Canvas);
    color: var(--tp-dialog-color, CanvasText);
    box-shadow: var(--tp-dialog-shadow, 0 1rem 3rem rgb(0 0 0 / 25%));
  }

  dialog::backdrop {
    background: var(--tp-dialog-backdrop, rgb(0 0 0 / 40%));
  }
`;
