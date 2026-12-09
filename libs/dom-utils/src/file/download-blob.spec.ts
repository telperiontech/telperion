// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { downloadBlob } from './download-blob';

describe('downloadBlob', () => {
  const blob = new Blob(['BEGIN:VCALENDAR'], { type: 'text/calendar' });
  const { createObjectURL, revokeObjectURL } = URL;
  let clicked: { href: string; download: string; connected: boolean }[];

  beforeEach(() => {
    vi.useFakeTimers();
    clicked = [];
    URL.createObjectURL = vi.fn(() => 'blob:https://example.com/1');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.href, download: this.download, connected: this.isConnected });
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
  });

  it('clicks a download link to an object URL of the blob', () => {
    downloadBlob(blob, 'weekly-sync.ics');

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(clicked).toEqual([{ href: 'blob:https://example.com/1', download: 'weekly-sync.ics', connected: false }]);
  });

  it('revokes the object URL on the next task', () => {
    downloadBlob(blob, 'weekly-sync.ics');

    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:https://example.com/1');
  });
});
