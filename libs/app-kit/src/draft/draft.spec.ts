import { BehaviorSubject, Subject, throwError } from 'rxjs';

import { collect, manualWork, settle } from '../../testing/action/action-helpers';
import { now } from '../../testing/draft/draft-helpers';
import { action } from '../action';
import { draft } from './draft';

interface Item {
  title: string;
  text: string;
}

describe('draft', () => {
  const setup = (saved: Partial<Item> = { title: 'Old', text: 'Text' }) => {
    const saved$ = new BehaviorSubject<Partial<Item> | null>(saved);
    const work = manualWork<Partial<Item>>();
    const save = action(work.work);
    const item = draft({ saved$, savedBy: save });

    return { saved$, work, save, item, state: () => now(item.state$), changes: () => now(item.changes$) };
  };

  describe('the difference', () => {
    it('is what was typed over the saved values', () => {
      const { item, state } = setup();

      expect(state()).toMatchObject({ value: { title: 'Old', text: 'Text' }, changes: {}, unsaved: false });
      item.edit({ title: 'New' });
      expect(state()).toMatchObject({ value: { title: 'New', text: 'Text' }, changes: { title: 'New' }, unsaved: true });
    });

    it('is gone when the text is typed back or discarded', () => {
      const { item, state } = setup();

      item.edit({ title: 'New' });
      item.edit({ title: 'Old' });
      expect(state().unsaved).toBe(false);
      item.edit({ title: 'New' });
      item.discard();
      expect(state()).toMatchObject({ value: { title: 'Old' }, unsaved: false });
    });

    it('counts emptying a filled field, not an empty value for another', () => {
      const { item, changes } = setup({ title: 'Old', text: undefined });

      item.edit({ text: '' });
      expect(changes()).toEqual({});
      item.edit({ title: '' });
      expect(changes()).toEqual({ title: '' });
    });

    it('needs no saved copy for something new', () => {
      const note = draft<Item>();

      note.edit({ title: '' });
      expect(now(note.state$).unsaved).toBe(false);
      note.edit({ title: 'A' });
      expect(now(note.changes$)).toEqual({ title: 'A' });
    });
  });

  describe('a new saved copy', () => {
    it('updates the fields nobody typed in, and names the others as conflicts', () => {
      const { item, saved$, state } = setup();

      item.edit({ title: 'Mine' });
      saved$.next({ title: 'Old', text: 'Their text' });
      expect(state()).toMatchObject({ value: { title: 'Mine', text: 'Their text' }, conflicts: [] });
      saved$.next({ title: 'Theirs', text: 'Their text' });
      expect(state()).toMatchObject({ value: { title: 'Mine' }, conflicts: ['title'] });
      saved$.next({ title: 'Mine' });
      expect(state()).toMatchObject({ value: { title: 'Mine', text: 'Their text' }, unsaved: false, conflicts: [] });
    });

    it('that arrives after the typing started is no conflict', () => {
      const saved$ = new Subject<Item | undefined>();
      const item = draft({ saved$ });

      item.edit({ title: 'Mine' });
      saved$.next(undefined);
      saved$.next({ title: 'Old', text: 'Text' });
      expect(now(item.state$)).toMatchObject({ value: { title: 'Mine', text: 'Text' }, unsaved: true, conflicts: [] });
    });

    it('that cannot be read leaves the draft alone', () => {
      const item = draft<Item>({ saved$: throwError(() => new Error('offline')) });

      item.edit({ title: 'Mine' });
      expect(now(item.state$)).toMatchObject({ unsaved: true });
    });
  });

  describe('saving', () => {
    it('makes what was sent saved, and leaves what was typed since', async () => {
      const { item, save, work, state } = setup();
      const change = { title: 'One' };

      item.edit(change);
      save.run(change);
      expect(state()).toMatchObject({ unsaved: true, pending: true, sending: ['title'] });
      item.edit({ text: 'More' });
      work.succeed(change);
      await settle();
      expect(state()).toMatchObject({ changes: { text: 'More' }, pending: false });

      const again = { title: 'Two' };

      item.edit(again);
      save.run(again);
      item.edit({ title: 'Two and a half' });
      work.succeed(again);
      await settle();
      expect(state()).toMatchObject({ changes: { title: 'Two and a half', text: 'More' }, conflicts: [] });
      item.edit({ title: 'Two' });
      expect(state().changes).toEqual({ text: 'More' });
    });

    it('that fails changes nothing', async () => {
      const { item, save, work, state } = setup();
      const change = { title: 'One' };

      item.edit(change);
      save.run(change);
      work.fail(change);
      await settle();
      expect(state()).toMatchObject({ changes: { title: 'One' }, pending: false });
    });

    it('shows the answer of the server, whenever it arrives', async () => {
      const { item, save, saved$, work, state } = setup();
      const change = { title: 'cli' };

      item.edit(change);
      save.run(change);
      saved$.next({ title: 'CLI' });
      expect(state().value.title).toBe('cli');
      work.succeed(change);
      await settle();
      expect(state()).toMatchObject({ value: { title: 'CLI' }, unsaved: false });

      const next = { title: 'api' };

      item.edit(next);
      save.run(next);
      work.succeed(next);
      await settle();
      expect(state()).toMatchObject({ value: { title: 'api' }, unsaved: false });
      saved$.next({ title: 'API' });
      expect(state()).toMatchObject({ value: { title: 'API' }, unsaved: false });
    });

    it('of something else by the same action leaves the draft unsaved', async () => {
      const { item, save, work, state } = setup();
      const other = { text: 'Only the text' };

      item.edit({ title: 'Mine' });
      save.run(other);
      work.succeed(other);
      await settle();
      expect(state()).toMatchObject({ changes: { title: 'Mine' } });
    });

    it('takes what a waiting run sends from its input, not from what is typed by then', async () => {
      const work = manualWork<Partial<Item>>();
      const save = action(work.work, { strategy: 'concat' });
      const item = draft({ savedBy: save });
      const [first, second] = [{ text: 'Text' }, { title: 'One' }];

      item.edit({ title: 'One', text: 'Text' });
      save.run(first);
      save.run(second);
      item.edit({ title: 'One and more' });
      work.succeed(first);
      await settle();
      work.succeed(second);
      await settle();
      expect(now(item.state$)).toMatchObject({ changes: { title: 'One and more' }, pending: false });
    });

    it('can be told what a run sends', async () => {
      const save = action((_title: string) => Promise.resolve());
      const item = draft<Item, string>({ savedBy: save, sent: title => ({ title }) });

      item.edit({ title: 'One' });
      await save.call('One');
      expect(now(item.state$).unsaved).toBe(false);
    });

    it('does not stay pending for a run that was replaced', async () => {
      const work = manualWork<Partial<Item>>();
      const save = action(work.work, { strategy: 'switch' });
      const item = draft({ savedBy: save });
      const [first, second] = [{ title: 'One' }, { title: 'Two' }];

      item.edit(first);
      save.run(first);
      item.edit(second);
      save.run(second);
      work.succeed(second);
      await settle();
      item.edit({ title: 'Three' });
      expect(now(item.state$)).toMatchObject({ unsaved: true, pending: false });
    });

    it('is known to whoever hears of the success', async () => {
      const save = action((_: Partial<Item>) => Promise.resolve('id'));
      const item = draft<Item>({ savedBy: save });
      const unsaved: boolean[] = [];

      save.succeeded.subscribe(() => unsaved.push(now(item.state$).unsaved));
      item.edit({ title: 'One' });
      await save.call({ title: 'One' });
      expect(unsaved).toEqual([false]);
    });
  });

  it('forgets text and answers about fields that were replaced', async () => {
    const { item, save, work, state } = setup();
    const change = { title: 'One' };

    item.edit(change);
    save.run(change);
    item.reset({ title: '' });
    expect(state()).toMatchObject({ value: { title: '' }, unsaved: false, pending: false });
    work.succeed(change);
    await settle();
    item.edit({ title: 'One' });
    expect(state().unsaved).toBe(true);
  });

  it('takes an edit made while it tells its state', () => {
    const item = draft<Item>();

    item.changes$.subscribe(({ title, text }) => title && !text && item.edit({ text: `About ${title}` }));
    item.edit({ title: 'Ada' });
    expect(now(item.changes$)).toEqual({ title: 'Ada', text: 'About Ada' });
  });

  it('completes with dispose() and follows nothing after it', () => {
    const { item, saved$ } = setup();
    const ends: string[] = [];

    item.state$.subscribe({ complete: () => ends.push('state') });
    item.dispose();
    saved$.next({ title: 'Later' });
    item.edit({ title: 'Never' });
    expect(ends).toEqual(['state']);
    expect(saved$.observed).toBe(false);
    expect(collect(item.value$)).toEqual([{ title: 'Old', text: 'Text' }]);
  });
});
