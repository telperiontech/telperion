import { Subject } from 'rxjs';

import { action } from '../src/action';
import { createNotices, type Message, type MessageInput, messages, type Notices, noticesOf } from '../src/notices';

const save = action(async (input: { id: number }) => `${input.id}`);

describe('the types of notices', () => {
  it('come from the model', () => {
    expectTypeOf(createNotices(messages)).toEqualTypeOf<Notices<MessageInput, Message>>();
    expectTypeOf(createNotices({ from: (code: number) => ({ code }) })).toEqualTypeOf<Notices<number, { code: number }>>();
  });

  it('refuse what the model does not know', () => {
    const notices = createNotices(messages);

    // @ts-expect-error no such kind
    notices.show({ kind: 'warning', text: 'Careful' });
    // @ts-expect-error not a message
    notices.follow(new Subject<number>());
  });

  it('go through noticesOf, both ways', () => {
    const notices = createNotices(messages);

    notices.follow(noticesOf(save, {
      success: ({ input, value }) => `${input.id} ${value}`,
      failure: ({ error, input }) => ({ kind: 'error', text: `${input.id} ${String(error)}` }),
    }));
    notices.follow([noticesOf(save, { success: { kind: 'info', text: 'Saved' }, failure: null })]);
    notices.follow([
      noticesOf(save, { success: null, failure: ({ error }) => ({ kind: 'error', text: String(error) }) }),
      noticesOf(save, { success: ({ value }) => (value ? { kind: 'info', text: value } : null), failure: null }),
    ]);
    // @ts-expect-error what a failure says is a decision
    noticesOf(save, { success: 'Saved' });
  });
});
