import { css } from "lit";

/** The styles of `<tp-range>`: a track, the progress up to the value, and a thumb at the value */
export const rangeStyles = css`
  :host {
    --_size: var(--tp-range-thumb-size, 1em);
    --_color: var(--tp-range-color, var(--tp-color-primary, #2563eb));

    display: inline-block;
    position: relative;
    inline-size: 10em;
    block-size: var(--_size);
    vertical-align: middle;
    cursor: pointer;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    outline: none;
  }

  :host([hidden]) {
    display: none;
  }

  :host([disabled]) {
    cursor: default;
    opacity: 0.5;
  }

  [part="track"] {
    position: absolute;
    inset-inline: 0;
    inset-block-start: 50%;
    block-size: var(--tp-range-track-size, 0.25em);
    translate: 0 -50%;
    border-radius: 999px;
    background: var(--tp-range-track-color, color-mix(in oklab, currentColor 20%, transparent));
  }

  [part="progress"] {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    inline-size: var(--tp-range-fill);
    border-radius: inherit;
    background: var(--_color);
  }

  [part="thumb"] {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-start: var(--tp-range-fill);
    inline-size: var(--_size);
    block-size: var(--_size);
    margin-inline-start: calc(var(--_size) / -2);
    translate: 0 -50%;
    border-radius: 50%;
    background: var(--_color);
    box-sizing: border-box;
  }

  :host(:focus-visible) [part="thumb"] {
    outline: 2px solid var(--_color);
    outline-offset: 2px;
  }
`;
