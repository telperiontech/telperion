// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pageHidden } from './page-hidden';

describe('pageHidden', () => {
  const show = (state: DocumentVisibilityState) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
  };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('says it now and on every change', () => {
    const seen: boolean[] = [];

    show('hidden');

    const watching = pageHidden().subscribe(hidden => seen.push(hidden));

    show('hidden');
    show('visible');
    watching.unsubscribe();
    show('hidden');
    expect(seen).toEqual([true, false]);
  });

  it('is false where there is no document', () => {
    const seen: boolean[] = [];
    const complete = vi.fn();

    vi.stubGlobal('document', undefined);
    pageHidden().subscribe({ next: hidden => seen.push(hidden), complete });
    expect(seen).toEqual([false]);
    expect(complete).toHaveBeenCalledOnce();
  });
});
