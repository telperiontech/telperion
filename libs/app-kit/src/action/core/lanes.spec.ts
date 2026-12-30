import type { ActionStrategy } from '../action.types';
import { Call } from './call';
import { type Command, initialStep, reduceLanes } from './lanes';

describe('reduceLanes', () => {
  it.each<ActionStrategy>(['exhaust', 'switch', 'concat', 'merge', 'join', 'trailing'])('keeps nothing for a key once its runs ended (%s)', strategy => {
    const reduce = reduceLanes<string, string>(strategy);
    const fold = (commands: Command<string, string>[]) => commands.reduce(reduce, initialStep<string, string>());
    const calls = [new Call<string, string>('a1', 'a'), new Call<string, string>('a2', 'a'), new Call<string, string>('b1', 'b')];
    const arrivals = calls.map((call): Command<string, string> => ({ type: 'call', call }));
    const settled = calls.map((call): Command<string, string> => ({ type: 'settled', call, result: { input: call.input, value: '' } }));

    expect([...fold(arrivals).lanes.keys()]).toEqual(['a', 'b']);
    expect(fold([...arrivals, ...settled]).lanes.size).toBe(0);
    expect(fold([...arrivals, { type: 'cancel' }]).lanes.size).toBe(0);
  });

  it('forgets which replaced runs had done their work', () => {
    const reduce = reduceLanes<string, string>('switch');
    const [first, second] = ['a', 'b'].map(input => new Call<string, string>(input, null));
    const commands: Command<string, string>[] = [
      { type: 'call', call: first },
      { type: 'worked', call: first, success: { input: 'a', value: '' } },
      { type: 'call', call: second },
    ];

    expect(commands.reduce(reduce, initialStep<string, string>()).lanes.get(null)).toMatchObject({ running: [second], worked: [] });
  });
});
