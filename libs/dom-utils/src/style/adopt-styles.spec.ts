// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { adoptStyles } from './adopt-styles';

/** jsdom has neither `adoptedStyleSheets` nor `replaceSync`, so sheets are stand-ins. */
const sheet = () => ({}) as CSSStyleSheet;
/** A shadow root with `adoptedStyleSheets`, as browsers give it. */
const shadowRoot = (sheets: CSSStyleSheet[] = []) => {
  const root = document.createElement('div').attachShadow({ mode: 'open' });

  Object.defineProperty(root, 'adoptedStyleSheets', { value: sheets, writable: true, configurable: true });

  return root as ShadowRoot & { adoptedStyleSheets: CSSStyleSheet[] };
};

describe('adoptStyles', () => {
  it('adopts sheets into a shadow root, after the ones already adopted', () => {
    const existing = sheet();
    const a = sheet();
    const root = shadowRoot([existing]);

    adoptStyles(root, a, { styleSheet: a });
    adoptStyles(root, a);

    expect(root.adoptedStyleSheets).toEqual([existing, a]);
  });

  it('adopts into the root an element is in', () => {
    const a = sheet();
    const root = shadowRoot();
    const element = document.createElement('span');

    root.append(element);
    adoptStyles(element.getRootNode(), a);

    expect(root.adoptedStyleSheets).toEqual([a]);
  });

  it('skips a css result without a sheet', () => {
    const root = shadowRoot();

    adoptStyles(root, { styleSheet: undefined });

    expect(root.adoptedStyleSheets).toEqual([]);
  });

  it('does nothing for a node without stylesheets', () => {
    const detached = document.createElement('span');

    expect(() => adoptStyles(detached.getRootNode(), sheet())).not.toThrow();
    expect('adoptedStyleSheets' in detached).toBe(false);
  });
});
