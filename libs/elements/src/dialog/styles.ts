import { css } from "lit";

/**
 * The dialog's look and its open/close animation.
 *
 * The animation is one set of transitions on the dialog and its backdrop: `opacity` (and `scale` on
 * the dialog) go from the start values to the open ones, `@starting-style` gives the values a dialog
 * starts from when it opens, and `display` / `overlay` are transitioned with
 * `transition-behavior: allow-discrete`, so a closing dialog stays shown, in the top layer, until it
 * has faded out. Every value is a custom property; with `prefers-reduced-motion: reduce` the dialog
 * does not grow, it only fades.
 */
export const dialogStyles = css`
  :host {
    display: contents;
    --tp-dialog-start-scale-used: var(--tp-dialog-start-scale, 0.95);
  }

  dialog,
  dialog::backdrop {
    opacity: 0;
    transition-behavior: allow-discrete;
    transition-duration: var(--tp-dialog-duration, 150ms);
    transition-timing-function: var(--tp-dialog-easing, ease-out);
    transition-property: opacity, display, overlay;
  }

  dialog {
    transition-property: opacity, scale, display, overlay;
    box-sizing: border-box;
    max-inline-size: min(var(--tp-dialog-max-width, 32rem), calc(100vw - 2rem));
    max-block-size: calc(100dvh - 2rem);
    padding: var(--tp-dialog-padding, 1.5rem);
    border: var(--tp-dialog-border, 0);
    border-radius: var(--tp-dialog-radius, 0.5rem);
    background: var(--tp-dialog-background, Canvas);
    color: var(--tp-dialog-color, CanvasText);
    box-shadow: var(--tp-dialog-shadow, 0 1rem 3rem rgb(0 0 0 / 25%));
    clip-path: var(--tp-dialog-clip-path, none);
    scale: var(--tp-dialog-start-scale-used);
  }

  dialog::backdrop {
    background: var(--tp-dialog-backdrop, rgb(0 0 0 / 40%));
  }

  dialog[open] {
    opacity: 1;
    scale: 1;
  }

  dialog[open]::backdrop {
    opacity: 1;
  }

  @starting-style {
    dialog[open] {
      opacity: 0;
      scale: var(--tp-dialog-start-scale-used);
    }

    dialog[open]::backdrop {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :host {
      --tp-dialog-start-scale-used: 1;
    }
  }
`;
