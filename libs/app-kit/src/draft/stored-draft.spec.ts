import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
import { BehaviorSubject, NEVER, Subject } from 'rxjs';

import { settle } from '../../testing/action/action-helpers';
import { memoryStore, now } from '../../testing/draft/draft-helpers';
import { action } from '../action';
import { createDrafts } from './create-drafts';
import { draft } from './draft';
import { type DraftStore, keyValueDrafts, reactiveDrafts, type StoredDraft } from './draft-store';
import { storedDraft } from './stored-draft';

interface Item {
  title: string;
  text: string;
}

const KEY = 'item-1';
const typed = (title: string, base: unknown = null): StoredDraft => ({ fields: { title: { value: title, base } } });

describe('storedDraft', () => {
  const open = (store: DraftStore, saved: Partial<Item> | null = {}, delay = 0) => {
    const saved$ = new BehaviorSubject(saved);
    const item = storedDraft(draft<Item>({ saved$ }), { store, key: KEY, delay });

    return { saved$, item, state: () => now(item.state$) };
  };
  const later = () => settle().then(settle);

  it('keeps what is typed and puts it back', async () => {
    const store = memoryStore();
    const first = open(store, { title: 'Old' });

    await settle();
    first.item.edit({ title: 'New' });
    expect(first.state()).toMatchObject({ unsaved: true, kept: false });
    await later();
    expect(first.state()).toMatchObject({ kept: 'session', pending: false });
    expect(store.kept).toEqual({ [KEY]: typed('New', 'Old') });

    const second = open(store, { title: 'Old' });

    await settle();
    expect(second.state()).toMatchObject({ value: { title: 'New' }, restored: true, conflicts: [], kept: 'session' });
    expect(store.writes).toHaveLength(1);
  });

  it('names a field whose saved value has changed since', async () => {
    const { item, state } = open(memoryStore({ [KEY]: typed('Mine', 'Old') }), { title: 'Theirs' });

    await settle();
    expect(state()).toMatchObject({ value: { title: 'Mine' }, conflicts: ['title'] });
    item.discard();
    expect(state()).toMatchObject({ value: { title: 'Theirs' }, conflicts: [], restored: false });
  });

  it('forgets an old draft that says what is saved by now', async () => {
    const store = memoryStore({ [KEY]: typed('New', 'Old') });
    const { state } = open(store, { title: 'New' });

    await later();
    expect(state()).toMatchObject({ unsaved: false, restored: false });
    expect(store.kept).toEqual({});
  });

  it('removes the draft once it is saved or discarded', async () => {
    const store = memoryStore();
    const save = action((_: Partial<Item>) => Promise.resolve());
    const item = storedDraft(draft<Item>({ savedBy: save }), { store, key: KEY, delay: 0 });

    await settle();
    item.edit({ title: 'New' });
    await later();
    expect(store.kept).toHaveProperty(KEY);
    await save.call({ title: 'New' });
    expect(store.kept).toEqual({});
    item.edit({ title: 'Newer' });
    await later();
    expect(store.kept).toHaveProperty(KEY);
    item.discard();
    expect(store.kept).toEqual({});
  });

  it('lets what is typed before the store answers win', async () => {
    const answer = new Subject<StoredDraft>();
    const store = { ...memoryStore(), read: () => answer };
    const { item, state } = open(store);

    item.edit({ title: 'Now' });
    expect(state()).toMatchObject({ pending: true, kept: false });
    answer.next({ fields: { title: { value: 'Before' }, text: { value: 'Text' } } });
    expect(state()).toMatchObject({ value: { title: 'Now', text: 'Text' } });
    await later();
    expect(store.kept[KEY].fields).toMatchObject({ title: { value: 'Now' }, text: { value: 'Text' } });
  });

  it('loses nothing when it ends before the store answers', async () => {
    const answer = new Subject<StoredDraft>();
    const store = { ...memoryStore({ [KEY]: typed('Before') }), read: () => answer };
    const { item } = open(store);

    item.dispose();
    answer.next(typed('Before'));
    await later();
    expect(store.kept).toEqual({ [KEY]: typed('Before') });
  });

  it('stays away when it is discarded before the store answers', async () => {
    const answer = new Subject<StoredDraft>();
    const store = { ...memoryStore({ [KEY]: typed('Before') }), read: () => answer };
    const { item, state } = open(store);

    item.discard();
    answer.next(typed('Before'));
    await later();
    expect(state().unsaved).toBe(false);
    expect(store.kept).toEqual({});
  });

  it('writes what is waiting when it is told to, and when it ends', async () => {
    const store = memoryStore();
    const { item } = open(store, {}, 60_000);

    await settle();
    item.edit({ title: 'One' });
    item.keep();
    expect(store.kept).toEqual({ [KEY]: typed('One') });
    await settle();
    item.edit({ title: 'Two' });
    item.dispose();
    expect(store.kept).toEqual({ [KEY]: typed('Two') });
  });

  it('is not kept when the store fails or the value is no JSON, so leaving asks', async () => {
    const ask = vi.fn(() => false);
    const failing = open({ ...memoryStore(), read: () => Promise.reject(new Error()), write: () => Promise.reject(new Error('full')) });
    const file = open(memoryStore());
    const drafts = createDrafts({ ask });

    await settle();
    failing.item.edit({ title: 'New' });
    file.item.edit({ title: new File(['x'], 'x.txt') as unknown as string });
    drafts.add(failing.item, { label: 'Failing' });
    drafts.add(file.item, { label: 'File' });
    drafts.leave().subscribe();
    await vi.waitUntil(() => ask.mock.calls.length);
    expect(ask).toHaveBeenCalledWith(['Failing', 'File']);
  });

  it('may be left without a question once it is written', async () => {
    const ask = vi.fn(() => NEVER);
    const { item } = open(memoryStore({}, true), {}, 60_000);
    const drafts = createDrafts({ ask });
    const left = vi.fn();

    await settle();
    drafts.add(item, { label: 'Item' });
    item.edit({ title: 'New' });
    drafts.leave().subscribe(left);
    await settle();
    expect(left).toHaveBeenCalledWith(true);
    expect(now(item.state$).kept).toBe('permanent');
    expect(ask).not.toHaveBeenCalled();
  });

  it('works with a storage of text, and takes broken text as no draft', async () => {
    const storage = new Map<string, string>([[`draft-${KEY}`, '{broken']]);
    const store = keyValueDrafts({
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => storage.set(key, value),
      removeItem: async key => storage.delete(key),
    });
    const { item } = open(store);

    await later();
    item.edit({ title: 'New' });
    await later();
    expect(JSON.parse(storage.get(`draft-${KEY}`)!)).toEqual(typed('New'));
    item.discard();
    await later();
    expect(storage.size).toBe(0);
  });

  it('works with a reactive storage', async () => {
    const store = reactiveDrafts(new ReactiveWebLocalStorage('drafts-spec'));
    const { item, state } = open(store, { title: 'Old' });

    await vi.waitUntil(() => !state().pending);
    item.edit({ title: 'New' });
    await vi.waitUntil(() => state().kept === 'session');
    item.dispose();

    const next = open(store, { title: 'Old' });

    await vi.waitUntil(() => next.state().restored);
    expect(next.state()).toMatchObject({ value: { title: 'New' }, kept: 'session' });
    next.item.discard();
    await later();
    next.item.dispose();

    const last = open(store, { title: 'Old' });

    await later();
    expect(last.state().unsaved).toBe(false);
  });

  it('works where the storage cannot be opened', async () => {
    const { item, state } = open(keyValueDrafts(() => {
      throw new Error('blocked');
    }));

    await settle();
    item.edit({ title: 'New' });
    await later();
    expect(state()).toMatchObject({ unsaved: true, kept: false, pending: false });
  });
});
