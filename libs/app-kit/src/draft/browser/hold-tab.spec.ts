// @vitest-environment jsdom
import { memoryStore, now } from '../../../testing/draft/draft-helpers';
import { settle } from '../../../testing/action/action-helpers';
import { createDrafts, draft, storedDraft } from '..';
import { holdTab } from './hold-tab';

describe('holdTab', () => {
  const setup = () => {
    const drafts = createDrafts({ ask: () => false });
    const note = draft<{ text: string }>();
    const holding = holdTab(drafts).subscribe();

    return { drafts, note, holding };
  };
  /** Whether the browser would ask before it closes the tab */
  const asks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  const show = (state: DocumentVisibilityState) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
  };

  afterEach(() => vi.restoreAllMocks());

  it('makes the browser ask only while something would be lost', () => {
    const { drafts, note, holding } = setup();

    drafts.add(note, { label: 'Note' });
    expect(asks()).toBe(false);
    note.edit({ text: 'Hello' });
    expect(asks()).toBe(true);
    note.discard();
    expect(asks()).toBe(false);
    note.edit({ text: 'Hello' });
    holding.unsubscribe();
    expect(asks()).toBe(false);
  });

  it('has no listener while there is nothing to lose', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const { drafts, note, holding } = setup();
    const added = () => add.mock.calls.filter(([type]) => type === 'beforeunload').length;

    drafts.add(note, { label: 'Note' });
    expect(added()).toBe(0);
    note.edit({ text: 'Hello' });
    expect(added()).toBe(1);
    holding.unsubscribe();
  });

  it('asks about what is kept only as long as the tab, not about what is kept for good', async () => {
    const { drafts, holding } = setup();
    const inTab = storedDraft(draft<{ text: string }>(), { store: memoryStore(), key: 'a', delay: 0 });
    const forGood = storedDraft(draft<{ text: string }>(), { store: memoryStore({}, true), key: 'b', delay: 0 });
    const remove = drafts.add(inTab, { label: 'In the tab' });

    drafts.add(forGood, { label: 'For good' });
    await settle();
    inTab.edit({ text: 'Hello' });
    forGood.edit({ text: 'Hello' });
    await vi.waitUntil(() => now(inTab.state$).kept && now(forGood.state$).kept);
    expect(asks()).toBe(true);
    remove();
    expect(asks()).toBe(false);
    holding.unsubscribe();
  });

  it('writes and saves when the page is hidden', () => {
    const { drafts, note, holding } = setup();
    const flush = vi.fn();

    drafts.add(note, { label: 'Note', flush });
    show('visible');
    expect(flush).not.toHaveBeenCalled();
    show('hidden');
    expect(flush).toHaveBeenCalledOnce();
    holding.unsubscribe();
  });
});
