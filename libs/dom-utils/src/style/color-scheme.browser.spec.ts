import type { Subscription } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type ColorScheme, colorScheme } from './color-scheme';

describe('colorScheme', () => {
  const root = document.documentElement;
  const subscriptions: Subscription[] = [];
  const watch = (element: Element | ShadowRoot) => {
    const seen: ColorScheme[] = [];

    subscriptions.push(colorScheme(element).subscribe(scheme => seen.push(scheme)));

    return seen;
  };

  afterEach(() => {
    subscriptions.splice(0).forEach(subscription => subscription.unsubscribe());
    // Nothing of a probe stays
    expect(document.querySelectorAll('[aria-hidden]')).toHaveLength(0);
    root.removeAttribute('style');
    document.body.replaceChildren();
  });

  it('says it at once, and light for a page without a scheme', () => {
    expect(watch(document.body)).toEqual(['light']);
  });

  it('follows the scheme of the page', async () => {
    const seen = watch(document.body);

    root.style.colorScheme = 'dark';
    await vi.waitFor(() => expect(seen).toEqual(['light', 'dark']));
    root.style.colorScheme = 'light';
    await vi.waitFor(() => expect(seen).toEqual(['light', 'dark', 'light']));
  });

  it('is the scheme where the element is, also in a shadow root', async () => {
    const panel = document.body.appendChild(document.createElement('div'));

    panel.style.colorScheme = 'dark';
    expect(watch(panel.attachShadow({ mode: 'open' }))).toEqual(['dark']);
    expect(watch(document.body)).toEqual(['light']);
  });

  it('is up to date when a hidden element is shown again', async () => {
    const panel = document.body.appendChild(document.createElement('div'));
    const seen = watch(panel);

    panel.style.display = 'none';
    root.style.colorScheme = 'dark';
    await new Promise(resolve => setTimeout(resolve, 100));
    panel.style.display = '';
    await vi.waitFor(() => expect(seen).toEqual(['light', 'dark']));
  });
});
