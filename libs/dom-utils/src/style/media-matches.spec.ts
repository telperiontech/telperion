import { afterEach, describe, expect, it, vi } from 'vitest';

import { mediaMatches } from './media-matches';

describe('mediaMatches', () => {
  const fakeMedia = (matches: boolean) => Object.assign(new EventTarget(), { matches });

  afterEach(() => vi.unstubAllGlobals());

  it('says it now and on every change, until unsubscribed', () => {
    const media = fakeMedia(true);
    const matchMedia = vi.fn(() => media);
    const seen: boolean[] = [];
    const change = (matches: boolean) => Object.assign(media, { matches }).dispatchEvent(new Event('change'));

    vi.stubGlobal('matchMedia', matchMedia);

    const watching = mediaMatches('(min-width: 64rem)').subscribe(value => seen.push(value));

    change(false);
    change(false);
    watching.unsubscribe();
    change(true);
    expect(matchMedia).toHaveBeenCalledWith('(min-width: 64rem)');
    expect(seen).toEqual([true, false]);
  });

  it('says the fallback and ends without matchMedia', () => {
    const next = vi.fn();
    const complete = vi.fn();

    vi.stubGlobal('matchMedia', undefined);
    mediaMatches('print').subscribe(next);
    mediaMatches('print', true).subscribe({ next, complete });
    expect(next.mock.calls).toEqual([[false], [true]]);
    expect(complete).toHaveBeenCalledOnce();
  });
});
