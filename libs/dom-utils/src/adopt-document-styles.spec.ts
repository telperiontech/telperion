// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { adoptDocumentStyles } from './adopt-document-styles';

/** jsdom has neither `document.adoptedStyleSheets` nor `replaceSync`, so sheets are stand-ins. */
const sheet = () => ({}) as CSSStyleSheet;

describe('adoptDocumentStyles', () => {
  beforeEach(() => {
    Object.defineProperty(document, 'adoptedStyleSheets', { value: [], writable: true, configurable: true });
  });

  afterEach(() => {
    delete (document as { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets;
  });

  it('adopts sheets after the ones already adopted', () => {
    const existing = sheet();
    const a = sheet();
    const b = sheet();

    document.adoptedStyleSheets = [existing];
    adoptDocumentStyles(a, b);

    expect(document.adoptedStyleSheets).toEqual([existing, a, b]);
  });

  it('adopts the styleSheet of a css result', () => {
    const a = sheet();

    adoptDocumentStyles({ styleSheet: a });

    expect(document.adoptedStyleSheets).toEqual([a]);
  });

  it('adopts a sheet once, however often it is passed', () => {
    const a = sheet();

    adoptDocumentStyles(a, { styleSheet: a });
    adoptDocumentStyles(a);

    expect(document.adoptedStyleSheets).toEqual([a]);
  });

  it('skips a css result without a sheet', () => {
    adoptDocumentStyles({ styleSheet: undefined });

    expect(document.adoptedStyleSheets).toEqual([]);
  });

  it('does nothing without document.adoptedStyleSheets', () => {
    delete (document as { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets;

    expect(() => adoptDocumentStyles(sheet())).not.toThrow();
    expect(document.adoptedStyleSheets).toBeUndefined();
  });
});
