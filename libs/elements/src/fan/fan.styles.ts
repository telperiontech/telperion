import { css } from "lit";

import { ShadeMixerLitElement } from "../utils/shade-mixer-lit-element";

/**
 * The look of every option box of `<tp-fan>`: the options in the strip (document styles) and the copy
 * of the selected one in the trigger (shadow styles) share it, so the copy is the same size.
 */
const optionBox = css`
  box-sizing: border-box;
  display: block;
  padding: var(--tp-fan-option-padding, 0.25em 0.75em);
  white-space: nowrap;
`;
/** The selection tint, the way `<tp-option>` makes it from the host's `color`. */
const selectionTint = css`
  var(--tp-fan-selection-color, color-mix(in oklab, var(--tp-calc-element-color, var(--tp-color-contrast)) var(--tp-fan-selection-percent, 15%), transparent))
`;
/** The frame the trigger and the strip share, so the strip clipped to one option looks like the trigger. */
const frame = css`
  box-sizing: border-box;
  border: var(--tp-fan-border-width, 1px) solid var(--tp-fan-border-color, color-mix(in oklab, var(--tp-color-contrast) 20%, transparent));
  border-radius: var(--tp-fan-radius, 0.375em);
  background: var(--tp-fan-background, var(--tp-color-white));
`;

/**
 * The shadow styles of `<tp-fan>`. In `@layer base` and read from `--tp-fan-*` variables with their
 * defaults as the fallback, so a consumer's unlayered rules win and the variables can be set on any
 * ancestor.
 */
export const fanStyles = css`
  @layer base {
    :host {
      ${ShadeMixerLitElement.shadedElementStyles}
      display: inline-flex;
      vertical-align: middle;
    }

    :host([disabled]) {
      pointer-events: none;
      opacity: 0.6;
    }

    [part="trigger"] {
      ${frame}
      display: inline-flex;
      min-inline-size: 2em;
      min-block-size: calc(1lh + 0.5em);
      /* The size of the selected option, measured: an explicit size animates to the next one. */
      box-sizing: content-box;
      width: var(--tp-fan-calc-width, auto);
      height: var(--tp-fan-calc-height, auto);
      overflow: hidden;
      transition-property: width, height;
      transition-duration: var(--tp-fan-duration, 200ms);
      transition-timing-function: var(--tp-fan-easing, ease-out);
      cursor: pointer;
      outline-offset: 2px;

      /* Measured at the size it is about to take, where the folding strip goes. */
      &[data-placing] {
        transition: none;
      }

      /* Fills the trigger: in the strip the option stretches to its neighbours (the widest one in a
         column, the tallest in a row), and the trigger takes that size. */
      & tp-selected-content {
        flex: 1 0 auto;
      }

      & tp-option {
        ${optionBox}
        inline-size: 100%;
        block-size: 100%;
        background: ${selectionTint};
        color: var(--tp-fan-selection-contrast-color, currentColor);
      }
    }

    /* Always laid out (hidden while closed) so it can be measured before it opens: the strip opens
       from the selected option, wherever it is in the strip. */
    [part="strip"] {
      ${frame}
      position: fixed;
      inset: auto;
      left: var(--tp-fan-calc-left, 0);
      top: var(--tp-fan-calc-top, 0);
      margin: 0;
      padding: 0;
      overflow: visible;
      color: inherit;
      /* A grid, so the options can share one size along the axis: --tp-fan-option-size is the
         track size (auto: each its own; 1fr: all as large as the largest; or a length). Across the
         axis they stretch to the largest, as in a flex line. */
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: var(--tp-fan-option-size, auto);
      /* Its own size, not the popover's fit-content: a strip wider than the viewport slides, and 1fr
         options stay equal there instead of shrinking to their own size. The tracks keep their size
         too: WebKit stretches auto tracks (align-content: normal) to the viewport. */
      width: max-content;
      align-content: start;
      justify-content: start;
      visibility: hidden;
      translate: var(--tp-fan-calc-closed-translate, 0 0);
      clip-path: inset(
        calc(var(--tp-fan-calc-clip-top, 0px) - var(--tp-fan-border-width, 1px))
        calc(var(--tp-fan-calc-clip-right, 0px) - var(--tp-fan-border-width, 1px))
        calc(var(--tp-fan-calc-clip-bottom, 0px) - var(--tp-fan-border-width, 1px))
        calc(var(--tp-fan-calc-clip-left, 0px) - var(--tp-fan-border-width, 1px))
        round var(--tp-fan-radius, 0.375em)
      );
      transition-property: translate, clip-path, visibility, overlay, box-shadow;
      transition-duration: var(--tp-fan-duration, 200ms);
      transition-timing-function: var(--tp-fan-easing, ease-out);
      transition-behavior: allow-discrete;

      &:popover-open {
        visibility: visible;
        translate: var(--tp-fan-calc-open-translate, 0 0);
        clip-path: inset(0 round var(--tp-fan-radius, 0.375em));
        box-shadow: var(--tp-fan-shadow, 0 0.25em 0.75em color-mix(in oklab, var(--tp-color-black) 15%, transparent));
      }
    }

    :host([axis="block"]) [part="strip"] {
      grid-auto-flow: row;
      grid-auto-columns: auto;
      grid-auto-rows: var(--tp-fan-option-size, auto);
    }

    @media (prefers-reduced-motion: reduce) {
      [part="trigger"],
      [part="strip"] {
        transition-duration: 0s;
      }
    }
  }

  /* While the strip is placed for opening, it jumps there: the animation starts from that place. */
  [part="strip"][data-placing] {
    transition: none;
  }
`;

/** Document styles for the options of a `<tp-fan>`, which live in the light DOM. */
export const fanDocumentStyles = css`
  @layer base {
    tp-fan {
      ${ShadeMixerLitElement.shadedElementStyles}
    }

    /* More specific than the option's own rule, which is made for a scrolling list. */
    tp-fan tp-option:not([part]) {
      ${optionBox}
      --tp-select-selection-color: ${selectionTint};
      --tp-select-selection-contrast-color: var(--tp-fan-selection-contrast-color, currentColor);
    }
  }
`;
