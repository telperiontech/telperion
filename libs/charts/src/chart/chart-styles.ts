import { css } from 'lit';

/** The shadow styles of the axis charts: layout, text colours, the chrome tokens and the tooltip */
export const chartStyles = css`
  :host {
    display: block;
    /* The chrome as the engines see it: the product's token, else a mix of the text colour */
    --tpc-c-grid: var(--tpc-grid, color-mix(in oklab, currentColor 12%, transparent));
    --tpc-c-zero: var(--tpc-baseline, color-mix(in oklab, currentColor 40%, transparent));
    --tpc-c-surface: var(--tpc-surface, Canvas);
    font-variant-numeric: tabular-nums;
  }

  .chart {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: auto var(--tpc-plot-height, 10rem) auto;
    grid-template-areas:
      'legend legend'
      'value plot'
      '. category';
    column-gap: 0.5rem;
    row-gap: 0.25rem;
    position: relative;
  }

  .chart.horizontal {
    grid-template-rows: auto var(--tpc-plot-height, calc(var(--tpc-c-count, 4) * 2rem)) auto;
    grid-template-areas:
      'legend legend'
      'category plot'
      '. value';
  }

  .legend {
    grid-area: legend;
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0 0 0.5rem;
    padding: 0;
    list-style: none;
    color: var(--tpc-text, currentColor);
    font-size: 0.875em;
  }

  .legend li,
  .tooltip .row {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }

  .swatch {
    inline-size: 0.75rem;
    block-size: 0.75rem;
    border-radius: 2px;
    flex: none;
  }

  .labels {
    display: grid;
    color: var(--tpc-text-secondary, color-mix(in oklab, currentColor 65%, transparent));
    font-size: 0.75em;
    line-height: 1.2;
    white-space: nowrap;
    pointer-events: none;
  }

  .labels > * {
    grid-area: 1 / 1;
    align-self: start;
    justify-self: start;
  }

  .value-labels {
    grid-area: value;
  }

  .category-labels {
    grid-area: category;
  }

  .vertical .value-labels > *,
  .horizontal .category-labels > * {
    justify-self: end;
    translate: 0 calc(var(--at) - 50%);
  }

  .vertical .category-labels > *,
  .horizontal .value-labels > * {
    translate: calc(var(--at) - 50%) 0;
  }

  .plot {
    grid-area: plot;
    position: relative;
    min-inline-size: 0;
  }

  .engine,
  .overlay {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
  }

  .overlay {
    pointer-events: none;
  }

  .target {
    position: absolute;
    outline: none;
    border-radius: 4px;
  }

  .target:focus-visible {
    box-shadow: inset 0 0 0 2px var(--tpc-focus, currentColor);
  }

  .tooltip {
    margin: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--tpc-tooltip-border, var(--tpc-c-grid));
    border-radius: 6px;
    background: var(--tpc-tooltip-surface, Canvas);
    color: var(--tpc-tooltip-text, var(--tpc-text, CanvasText));
    font-size: 0.875em;
    line-height: 1.4;
    box-shadow: 0 2px 8px color-mix(in oklab, CanvasText 12%, transparent);
    pointer-events: none;
  }

  .tooltip .heading {
    margin: 0 0 0.25rem;
    font-weight: 600;
  }

  .tooltip .value {
    margin-inline-start: auto;
    padding-inline-start: 1rem;
  }

  .data {
    position: absolute;
    inline-size: 0;
    block-size: 0;
    overflow: hidden;
  }
`;
