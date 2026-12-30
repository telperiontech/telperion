// @vitest-environment jsdom
import type { Subscription } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { elementLanguage } from './element-language';

describe('elementLanguage', () => {
  const root = document.documentElement;
  const subscriptions: Subscription[] = [];
  const watch = (element: Element) => {
    const seen: string[] = [];

    subscriptions.push(elementLanguage(element).subscribe(language => seen.push(language)));

    return seen;
  };
  /** Mutation observers are told in a microtask */
  const flush = () => new Promise(resolve => setTimeout(resolve));

  afterEach(() => {
    subscriptions.splice(0).forEach(subscription => subscription.unsubscribe());
    root.removeAttribute('lang');
    document.body.replaceChildren();
  });

  it('is empty where the page names none', () => {
    expect(watch(document.body)).toEqual(['']);
  });

  it('follows the closest element with a language', async () => {
    root.lang = 'en';

    const section = document.body.appendChild(document.createElement('section'));
    const text = section.appendChild(document.createElement('p'));
    const seen = watch(text);

    section.lang = 'tr';
    await flush();
    root.lang = 'de';
    await flush();
    section.removeAttribute('lang');
    await flush();
    expect(seen).toEqual(['en', 'tr', 'de']);
  });

  it('looks around the shadow root it is in', async () => {
    root.lang = 'en';

    const inside = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'open' }).appendChild(document.createElement('p'));
    const seen = watch(inside);

    root.lang = 'tr';
    await flush();
    inside.lang = 'fr';
    await flush();
    expect(seen).toEqual(['en', 'tr', 'fr']);
  });

  it('stops when it is unsubscribed', async () => {
    const seen = watch(document.body);

    subscriptions.forEach(subscription => subscription.unsubscribe());
    root.lang = 'en';
    await flush();
    expect(seen).toEqual(['']);
  });
});
