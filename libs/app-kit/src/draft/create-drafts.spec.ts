import { type Observable, Subject } from 'rxjs';

import { collect, manualWork, settle } from '../../testing/action/action-helpers';
import { now } from '../../testing/draft/draft-helpers';
import { action } from '../action';
import { createDrafts } from './create-drafts';
import { draft } from './draft';

interface Note {
  text: string;
}

describe('createDrafts', () => {
  /** A question the test answers by hand */
  const question = () => {
    const asked: (readonly string[])[] = [];
    const answers = new Subject<boolean>();

    return { asked, answers, ask: (labels: readonly string[]): Observable<boolean> => (asked.push(labels), answers.asObservable()) };
  };
  const setup = (patience = 2000) => {
    const { asked, answers, ask } = question();
    const work = manualWork<Note>();
    const save = action(work.work);
    const note = draft<Note, Note>({ savedBy: save });
    const drafts = createDrafts({ ask, patience });

    return { asked, answers, work, save, note, drafts };
  };

  it('lets go at once when nothing is unsaved', () => {
    const { drafts, note, asked } = setup();

    drafts.add(note, { label: 'Note' });
    expect(collect(drafts.leave())).toEqual([true]);
    expect(asked).toEqual([]);
  });

  it('asks about what is unsaved, with its label at that moment', async () => {
    const { drafts, note, asked, answers } = setup();
    const label = vi.fn(() => 'Note');

    drafts.add(note, { label });
    note.edit({ text: 'Hello' });
    expect(label).not.toHaveBeenCalled();

    const stays = collect(drafts.leave());

    expect(asked).toEqual([['Note']]);
    answers.next(false);
    expect(stays).toEqual([false]);

    const leaves = collect(drafts.leave());

    answers.next(true);
    expect(leaves).toEqual([true]);
    expect(answers.observed).toBe(false);
  });

  it('saves what saves by itself, and waits for it', async () => {
    const { drafts, note, asked, save, work } = setup();
    const text = { text: 'Hello' };

    drafts.add(note, { label: 'Note', flush: () => save.run(text) });
    note.edit(text);

    const answer = collect(drafts.leave());

    expect(work.started).toEqual([text]);
    expect(answer).toEqual([]);
    work.succeed(text);
    await settle();
    expect(answer).toEqual([true]);
    expect(asked).toEqual([]);
  });

  it('asks when saving failed', async () => {
    const { drafts, note, asked, save, work } = setup();
    const text = { text: 'Hello' };

    drafts.add(note, { label: 'Note', flush: () => save.run(text) });
    note.edit(text);
    drafts.leave().subscribe();
    work.fail(text);
    await settle();
    expect(asked).toEqual([['Note']]);
  });

  it('asks when saving takes too long, and leaves by itself once it is saved after all', async () => {
    const { drafts, note, asked, answers, save, work } = setup(10);
    const text = { text: 'Hello' };

    drafts.add(note, { label: 'Note', flush: () => save.run(text) });
    note.edit(text);

    const answer = collect(drafts.leave());

    await vi.waitUntil(() => asked.length);
    expect(answer).toEqual([]);
    work.succeed(text);
    await settle();
    expect(answer).toEqual([true]);
    expect(answers.observed).toBe(false);
  });

  it('takes the question back when nobody waits for the answer anymore', () => {
    const { drafts, note, answers } = setup();

    drafts.add(note, { label: 'Note' });
    note.edit({ text: 'Hello' });

    const leaving = drafts.leave().subscribe();

    expect(answers.observed).toBe(true);
    leaving.unsubscribe();
    expect(answers.observed).toBe(false);
  });

  it('forgets a draft that was removed', () => {
    const { drafts, note } = setup();
    const remove = drafts.add(note, { label: 'Note' });

    note.edit({ text: 'Hello' });
    remove();
    expect(collect(drafts.leave())).toEqual([true]);
    expect(now(drafts.entries$)).toEqual([]);
  });

  it('answers for the groups below it, not for those above or beside it', () => {
    const { drafts: app, note, asked, answers } = setup();
    const panel = createDrafts({ parent: app });
    const other = createDrafts({ parent: app });

    panel.add(note, { label: 'Panel' });
    note.edit({ text: 'Hello' });
    expect(collect(other.leave())).toEqual([true]);
    app.leave().subscribe();
    panel.leave().subscribe();
    expect(asked).toEqual([['Panel'], ['Panel']]);
    answers.next(false);
    panel.dispose();
    expect(collect(app.leave())).toEqual([true]);
  });
});
