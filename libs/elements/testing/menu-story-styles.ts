import { html } from "lit";

/** The look of the menus in the stories; in an app it is the app's own. */
export const menuStoryStyles = html`
  <style>
    .menu-demo { min-height: 18rem; font: 1rem system-ui, sans-serif; color-scheme: light dark; }
    .menu-demo tp-menu {
      min-width: 11rem;
      margin-block: 4px;
      padding: 4px;
      border: 1px solid light-dark(#d4d4d8, #3f3f46);
      border-radius: 8px;
      background: light-dark(#fff, #18181b);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.15);
    }
    .menu-demo tp-menu tp-menu { margin-block: -5px; }
    .menu-demo tp-menu:focus { outline: none; }
    .menu-demo tp-menu > :is(a, button, [role^="menuitem"]) {
      display: block;
      box-sizing: border-box;
      width: 100%;
      padding: 0.45rem 0.75rem;
      border: 0;
      border-radius: 5px;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      text-decoration: none;
      cursor: pointer;
    }
    .menu-demo tp-menu > [role^="menuitem"]:focus { background: light-dark(#e4e4e7, #3f3f46); outline: none; }
    .menu-demo tp-menu > [aria-expanded="true"] { background: light-dark(#f4f4f5, #27272a); }
    .menu-demo tp-menu > :is([disabled], [aria-disabled="true"]) { opacity: 0.5; cursor: default; }
    .menu-demo tp-menu > [aria-haspopup="menu"]::after { content: "›"; float: inline-end; }
    .menu-demo tp-menu > [aria-checked]::before { content: "✓"; display: inline-block; width: 1.25rem; visibility: hidden; }
    .menu-demo tp-menu > [aria-checked="true"]::before { visibility: visible; }
    .menu-demo tp-menu > p { margin: 0; padding: 0.35rem 0.75rem; font-size: 0.8rem; opacity: 0.7; }
    .menu-demo tp-menu > hr { margin: 4px 0; border: 0; border-top: 1px solid light-dark(#e4e4e7, #3f3f46); }
    .menu-demo .rows { max-width: 24rem; margin: 0; padding: 0; list-style: none; }
    .menu-demo .row { display: flex; justify-content: space-between; align-items: center; padding: 0.6rem 0.75rem; border-radius: 6px; }
    .menu-demo .row[data-menu-open] { background: light-dark(#f4f4f5, #27272a); }
  </style>
`;
