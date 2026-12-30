import { collect, manualWork, outcomes, stateOf } from '../../testing/action/action-helpers';
import { action } from './action';
import type { ActionStrategy } from './action.types';

/** An action on names such as `a1`; with `keyed`, the strategy works per first letter */
function setup(strategy: ActionStrategy | undefined, keyed = false) {
  const manual = manualWork<string>();
  const subject = action(manual.work, { strategy, ...(keyed && { by: (name: string) => name[0] }) });

  return { ...manual, subject, settled: collect(subject.settled) };
}

describe('action strategies', () => {
  describe('exhaust', () => {
    it('is the default and ignores calls during a run', async () => {
      const { subject, started, succeed } = setup(undefined);
      const calls = [subject.call('a1'), subject.call('a2')];

      succeed('a1');
      calls.push(subject.call('a3'));
      succeed('a3');

      expect(started).toEqual(['a1', 'a3']);
      expect(await outcomes(calls)).toEqual(['a1!', 'ActionDropped', 'a3!']);
    });

    it('ignores per key', async () => {
      const { subject, started, succeed } = setup('exhaust', true);
      const calls = ['a1', 'a2', 'b1'].map(subject.call);

      expect(stateOf(subject).inputs).toEqual(['a1', 'b1']);
      started.forEach(name => succeed(name));

      expect(await outcomes(calls)).toEqual(['a1!', 'ActionDropped', 'b1!']);
    });
  });

  describe('switch', () => {
    it('cancels the run and starts the new one', async () => {
      const { subject, started, aborted, settled, succeed } = setup('switch');
      const calls = ['a1', 'a2'].map(subject.call);

      expect(aborted).toEqual(['a1']);
      expect(stateOf(subject).inputs).toEqual(['a2']);
      succeed('a1');
      succeed('a2');

      expect(started).toEqual(['a1', 'a2']);
      expect(settled).toEqual([{ input: 'a2', value: 'a2!' }]);
      expect(await outcomes(calls)).toEqual(['ActionDropped', 'a2!']);
    });

    it('replaces per key', async () => {
      const { subject, aborted, succeed } = setup('switch', true);
      const calls = ['a1', 'b1', 'a2'].map(subject.call);

      expect(aborted).toEqual(['a1']);
      expect(stateOf(subject).inputs).toEqual(['b1', 'a2']);
      ['b1', 'a2'].forEach(name => succeed(name));

      expect(await outcomes(calls)).toEqual(['ActionDropped', 'b1!', 'a2!']);
    });
  });

  describe('concat', () => {
    it('runs one after the other, also after a failure', async () => {
      const { subject, started, succeed, fail } = setup('concat');
      const calls = ['a1', 'a2', 'a3'].map(subject.call);

      expect(started).toEqual(['a1']);
      expect(stateOf(subject).inputs).toEqual(['a1']);
      fail('a1');
      expect(started).toEqual(['a1', 'a2']);
      expect(stateOf(subject)).toMatchObject({ pending: true, inputs: ['a2'] });
      ['a2', 'a3'].forEach(name => succeed(name));

      expect(stateOf(subject).pending).toBe(false);
      expect(await outcomes(calls)).toEqual(['no a1', 'a2!', 'a3!']);
    });

    it('queues per key', () => {
      const { subject, started, succeed } = setup('concat', true);

      ['a1', 'a2', 'b1'].forEach(subject.run);
      expect(started).toEqual(['a1', 'b1']);
      succeed('a1');

      expect(started).toEqual(['a1', 'b1', 'a2']);
    });
  });

  describe('merge', () => {
    it.each([false, true])('runs everything at once (by key: %s)', async keyed => {
      const { subject, settled, succeed } = setup('merge', keyed);
      const calls = ['a1', 'a2', 'b1'].map(subject.call);

      expect(stateOf(subject).inputs).toEqual(['a1', 'a2', 'b1']);
      succeed('a2');
      expect(stateOf(subject).inputs).toEqual(['a1', 'b1']);
      ['b1', 'a1'].forEach(name => succeed(name));

      expect(settled.map(({ input }) => input)).toEqual(['a2', 'b1', 'a1']);
      expect(await outcomes(calls)).toEqual(['a1!', 'a2!', 'b1!']);
    });
  });

  describe('join', () => {
    it('shares the run and its answer', async () => {
      const { subject, started, settled, succeed } = setup('join');
      const calls = ['a1', 'a2', 'a3'].map(subject.call);

      expect(stateOf(subject).inputs).toEqual(['a1']);
      succeed('a1');
      calls.push(subject.call('a4'));
      succeed('a4');

      expect(started).toEqual(['a1', 'a4']);
      expect(settled).toHaveLength(2);
      expect(await outcomes(calls)).toEqual(['a1!', 'a1!', 'a1!', 'a4!']);
    });

    it('shares a failure and a cancellation', async () => {
      const { subject, fail } = setup('join');
      const failed = ['a1', 'a2'].map(subject.call);

      fail('a1');

      const cancelled = ['a3', 'a4'].map(subject.call);

      subject.cancel();

      expect(await outcomes([...failed, ...cancelled])).toEqual(['no a1', 'no a1', 'ActionDropped', 'ActionDropped']);
    });

    it('shares per key', async () => {
      const { subject, started, succeed } = setup('join', true);
      const calls = ['a1', 'b1', 'a2'].map(subject.call);

      expect(started).toEqual(['a1', 'b1']);
      started.forEach(name => succeed(name));

      expect(await outcomes(calls)).toEqual(['a1!', 'b1!', 'a1!']);
    });
  });

  describe('trailing', () => {
    it('runs once more after the run, with the newest input', async () => {
      const { subject, started, succeed } = setup('trailing');
      const calls = ['a1', 'a2', 'a3'].map(subject.call);

      expect(started).toEqual(['a1']);
      succeed('a1');
      expect(started).toEqual(['a1', 'a3']);
      succeed('a3');

      expect(stateOf(subject).pending).toBe(false);
      expect(await outcomes(calls)).toEqual(['a1!', 'ActionDropped', 'a3!']);
    });

    it('also runs once more after a failure', () => {
      const { subject, started, fail } = setup('trailing');

      ['a1', 'a2'].forEach(subject.run);
      fail('a1');

      expect(started).toEqual(['a1', 'a2']);
    });

    it('keeps the newest input of each key', async () => {
      const { subject, started, succeed } = setup('trailing', true);
      const calls = ['a1', 'a2', 'b1', 'b2', 'a3'].map(subject.call);

      expect(started).toEqual(['a1', 'b1']);
      ['a1', 'b1', 'a3', 'b2'].forEach(name => succeed(name));

      expect(await outcomes(calls)).toEqual(['a1!', 'ActionDropped', 'b1!', 'b2!', 'a3!']);
    });
  });

  it.each(['exhaust', 'switch', 'concat', 'merge', 'join', 'trailing'] as const)('%s drops every open call on cancel, and runs again', async strategy => {
    const { subject, started, aborted, succeed } = setup(strategy, true);
    const calls = ['a1', 'a2', 'b1'].map(subject.call);

    subject.cancel();
    expect(aborted).toEqual(started);
    expect(stateOf(subject)).toMatchObject({ pending: false, inputs: [], error: null });
    calls.push(subject.call('a4'));
    succeed('a4');

    expect(await outcomes(calls)).toEqual(['ActionDropped', 'ActionDropped', 'ActionDropped', 'a4!']);
  });
});
