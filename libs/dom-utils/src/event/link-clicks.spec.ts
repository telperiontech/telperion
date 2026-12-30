// @vitest-environment jsdom
import type { Subscription } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { linkClicks } from './link-clicks';

describe('linkClicks', () => {
  let root: HTMLElement;
  let paths: string[];
  let subscription: Subscription;
  const page = (event: Event) => event.preventDefault();
  /** Clicks what `selector` finds; jsdom cannot navigate, so nothing of the click is left to it */
  const click = (target: Element | null, init: MouseEventInit = {}) =>
    target!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, ...init }));

  beforeEach(() => {
    root = document.createElement('main');
    paths = [];
    document.body.append(root);
    document.addEventListener('click', page);
    subscription = linkClicks(root).subscribe(({ url }) => paths.push(`${url.pathname}${url.search}${url.hash}`));
  });

  afterEach(() => {
    subscription.unsubscribe();
    document.removeEventListener('click', page);
    document.body.replaceChildren();
  });

  it('gives the address of a link, also when something in it was clicked', () => {
    root.innerHTML = '<a href="/projects/7?tab=a#top"><b>Seven</b></a>';
    click(root.querySelector('b'));

    expect(paths).toEqual(['/projects/7?tab=a#top']);
  });

  it('leaves the click to its subscriber, unhandled', () => {
    root.innerHTML = '<a href="/a">A</a>';
    document.removeEventListener('click', page);
    subscription.add(linkClicks(root).subscribe(({ event }) => {
      expect(event.defaultPrevented).toBe(false);
      event.preventDefault();
    }));

    expect(click(root.querySelector('a'))).toBe(false);
  });

  it('finds links in shadow roots', () => {
    root.append(document.createElement('div'));
    root.firstElementChild!.attachShadow({ mode: 'open' }).innerHTML = '<a href="/inside">Inside</a>';
    click(root.firstElementChild!.shadowRoot!.querySelector('a'));

    expect(paths).toEqual(['/inside']);
  });

  it.each([
    ['another origin', '<a href="https://example.com/a">A</a>'],
    ['a target', '<a href="/a" target="_blank">A</a>'],
    ['the target _self', '<a href="/a" target="_self">A</a>'],
    ['a download', '<a href="/a" download>A</a>'],
    ['no href', '<a>A</a>'],
    ['another scheme', '<a href="mailto:a@example.com">A</a>'],
  ])('leaves out a link with %s', (_, html) => {
    root.innerHTML = html;
    click(root.querySelector('a'));

    expect(paths).toEqual([]);
  });

  it.each([{ button: 1 }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { metaKey: true }])('leaves out a click with %o', init => {
    root.innerHTML = '<a href="/a">A</a>';
    click(root.querySelector('a'), init);

    expect(paths).toEqual([]);
  });

  it('leaves out clicks somebody has handled, and those beside a link', () => {
    root.innerHTML = '<a href="/a">A</a><p>Text</p>';
    root.querySelector('a')!.addEventListener('click', page);
    click(root.querySelector('a'));
    click(root.querySelector('p'));

    expect(paths).toEqual([]);
  });

  it('leaves out a link around the element', () => {
    const link = document.body.appendChild(document.createElement('a'));

    link.href = '/around';
    link.append(root);
    click(root);

    expect(paths).toEqual([]);
  });

  it('stops listening when it is unsubscribed', () => {
    root.innerHTML = '<a href="/a">A</a>';
    subscription.unsubscribe();
    click(root.querySelector('a'));

    expect(paths).toEqual([]);
  });
});
