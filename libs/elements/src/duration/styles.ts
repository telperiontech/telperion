import { css } from "lit";

export const durationStyles = css`
  :host {
    display: inline;
  }

  :host([hidden]) {
    display: none;
  }

  /* Tabular digits keep live durations from jittering as numbers change. */
  time {
    font-variant-numeric: var(--tp-duration-numeric, tabular-nums);
  }
`;
