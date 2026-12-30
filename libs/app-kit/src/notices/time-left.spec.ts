import { BehaviorSubject, firstValueFrom } from 'rxjs';

import { createNotices, messages, timeLeft } from '.';

describe('timeLeft', () => {
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  it('counts down to 0 in full steps, also from the middle of one', async () => {
    const notices = createNotices({ ...messages, lasts: () => 3000 });
    const left: number[] = [];
    const complete = vi.fn();

    notices.show('Saved');

    const [notice] = await firstValueFrom(notices.list$);

    vi.advanceTimersByTime(400);
    timeLeft(notice).subscribe({ next: value => left.push(value), complete });
    vi.advanceTimersByTime(599);
    expect(left).toEqual([3000]);
    vi.advanceTimersByTime(1);
    expect(left).toEqual([3000, 2000]);
    vi.advanceTimersByTime(2000);
    expect(left).toEqual([3000, 2000, 1000, 0]);
    expect(complete).toHaveBeenCalledOnce();
  });

  it('says one value for a notice that is held or stays', async () => {
    const notices = createNotices(messages);
    const left: number[] = [];

    notices.show('Saved');
    notices.show({ kind: 'error', text: 'Declined' });
    notices.holdWhile(new BehaviorSubject(true));
    (await firstValueFrom(notices.list$)).forEach(notice => timeLeft(notice).subscribe(value => left.push(value)));
    vi.advanceTimersByTime(10_000);
    expect(left).toEqual([6000, Infinity]);
  });
});
