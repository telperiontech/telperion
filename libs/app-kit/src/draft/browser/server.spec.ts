import { createDrafts } from '..';
import { holdTab } from './hold-tab';

describe('holdTab on a server', () => {
  it('completes at once', () => {
    const complete = vi.fn();

    holdTab(createDrafts({ ask: () => false })).subscribe({ complete });
    expect(complete).toHaveBeenCalledOnce();
  });
});
