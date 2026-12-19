import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeBrowser, FakeScroller } from '../../testing/custom-event';
import { LogicalAxes } from './logical-axes';

describe('LogicalAxes', () => {
  beforeEach(fakeBrowser);
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    ['horizontal-tb', 'ltr', { block: 20, inline: 10 }],
    ['horizontal-tb', 'rtl', { block: 20, inline: -10 }],
    ['vertical-rl', 'ltr', { block: -10, inline: 20 }],
    ['vertical-lr', 'ltr', { block: 10, inline: 20 }],
    ['vertical-rl', 'rtl', { block: -10, inline: -20 }],
    ['sideways-lr', 'ltr', { block: 10, inline: -20 }],
  ])('maps a movement right and down in %s %s', (writingMode, direction, logical) => {
    expect(LogicalAxes.of(new FakeScroller({ writingMode, direction }) as unknown as Element, 10, 20)).toEqual(logical);
  });

  it('maps a size onto the axes, without signs', () => {
    const vertical = new FakeScroller({ writingMode: 'vertical-rl', direction: 'rtl' }) as unknown as Element;

    expect(LogicalAxes.size(vertical, 300, 200)).toEqual({ block: 300, inline: 200 });
  });

  it('reads an unknown writing mode as horizontal', () => {
    expect(LogicalAxes.of(new FakeScroller({ writingMode: 'tb' }) as unknown as Element, 1, 2)).toEqual({ block: 2, inline: 1 });
  });

  it('names the end a movement goes toward', () => {
    expect([LogicalAxes.edgeOf(-1), LogicalAxes.edgeOf(1)]).toEqual(['start', 'end']);
  });
});
