import { collect, manualWork } from '../../testing/action/action-helpers';
import { action } from '../action';
import { noticesOf } from '.';

describe('noticesOf', () => {
  it('says how each run ended, in the words for it', () => {
    const { work, succeed, fail } = manualWork<string>();
    const save = action(work, { strategy: 'merge' });
    const said = collect(noticesOf(save, {
      success: 'Saved',
      failure: ({ error, input }) => `${input}: ${(error as Error).message}`,
    }));

    save.run('a');
    save.run('b');
    fail('b', 'refused');
    succeed('a');
    expect(said).toEqual(['b: refused', 'Saved']);
  });

  it('says nothing for `null`, for a function that gives it, and for a cancelled run', () => {
    const { work, succeed, fail } = manualWork<string>();
    const save = action(work);
    const said = collect(noticesOf(save, { success: ({ value }) => (value === 'quiet' ? null : value), failure: null }));

    save.run('a');
    succeed('a', 'quiet');
    save.run('b');
    fail('b');
    save.run('c');
    save.cancel();
    save.run('d');
    succeed('d', 'done');
    expect(said).toEqual(['done']);
  });
});
