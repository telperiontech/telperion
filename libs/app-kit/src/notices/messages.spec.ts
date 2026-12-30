import { firstValueFrom } from 'rxjs';

import { createNotices, messages } from '.';

describe('messages', () => {
  const run = () => undefined;

  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  it('makes a success of a text and keeps what is given', () => {
    expect(messages.from('Saved')).toEqual({ kind: 'success', text: 'Saved' });
    expect(messages.from({ kind: 'info', text: 'Copied' })).toEqual({ kind: 'info', text: 'Copied' });
  });

  it('stays for 6 seconds, for 10 with an action, and as an error until it is closed', async () => {
    const notices = createNotices(messages);
    const texts = async () => (await firstValueFrom(notices.list$)).map(({ content }) => content.text);

    notices.show('Saved');
    notices.show({ text: 'Removed', action: { label: 'Undo', run } });
    notices.show({ kind: 'error', text: 'Declined', action: { label: 'Retry', run } });
    vi.advanceTimersByTime(6000);
    expect(await texts()).toEqual(['Removed', 'Declined']);
    vi.advanceTimersByTime(4000);
    expect(await texts()).toEqual(['Declined']);
  });

  it('shows the same text once, and each one with an action', async () => {
    const notices = createNotices({ ...messages, limit: 5 });

    notices.show('Saved');
    notices.show('Saved');
    notices.show({ kind: 'info', text: 'Saved' });
    notices.show({ text: 'Removed', action: { label: 'Undo', run } });
    notices.show({ text: 'Removed', action: { label: 'Undo', run } });
    expect((await firstValueFrom(notices.list$)).map(({ content }) => content.text)).toEqual(['Saved', 'Saved', 'Removed', 'Removed']);
  });

  it('reads an error at once', () => {
    expect([messages.from('Saved'), messages.from({ kind: 'error', text: 'Declined' })].map(messages.says)).toEqual([
      { text: 'Saved', urgent: false },
      { text: 'Declined', urgent: true },
    ]);
  });
});
