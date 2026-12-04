import { css } from "lit";

/**
 * The host takes its width from CSS (`10em` by default); the SVG fills it and
 * keeps the square aspect ratio of its `viewBox`. Colors default to black on
 * white, the contrast scanners read reliably.
 */
export const qrStyles = css`
  :host {
    display: inline-block;
    inline-size: 10em;
    vertical-align: middle;
  }

  :host([hidden]) {
    display: none;
  }

  svg {
    display: block;
    inline-size: 100%;
    block-size: auto;
  }

  .background {
    fill: var(--tp-qr-background, white);
  }

  .modules {
    fill: var(--tp-qr-color, black);
  }
`;
