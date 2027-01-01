import { act, fireEvent, render } from '@testing-library/react';
import { createNotices, messages } from '@telperion/app-kit/notices';
import { StrictMode } from 'react';

import { useNoticeList } from './notice-list.hook';
import { useNotices } from './notices.hook';

describe('useNoticeList', () => {
  const setup = (focusKey?: string) => {
    const notices = createNotices(messages);
    const Toasts = ({ open = true }: { open?: boolean }) => {
      const list = useNotices(notices);
      const ref = useNoticeList(notices, { focusKey });

      return open && (
        <ol ref={ref} aria-label="Notices">
          {list.map(({ id, content }) => (
            <li key={id} data-notice={id}>
              <span>{content.text}</span>
              <button>Close</button>
            </li>
          ))}
        </ol>
      );
    };
    const view = render(<Toasts />, { wrapper: StrictMode });
    const pass = (time: number) => act(() => void jest.advanceTimersByTime(time));
    const texts = () => view.queryAllByRole('listitem').map(row => row.firstChild?.textContent);

    return { ...view, notices, Toasts, pass, texts };
  };

  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => void jest.useRealTimers());

  it('stops the time while the pointer is over the list', () => {
    const { notices, getByRole, pass, texts } = setup();

    act(() => notices.show('Saved'));
    fireEvent(getByRole('list'), new Event('pointerenter'));
    pass(60_000);
    expect(texts()).toEqual(['Saved']);
    fireEvent(getByRole('list'), new Event('pointerleave'));
    pass(6_000);
    expect(texts()).toEqual([]);
  });

  it('closes the notice the focus is in with Escape, and moves the focus to the next one', () => {
    const { notices, getAllByRole, texts } = setup();

    act(() => ['Saved', 'Sent'].forEach(notices.show));
    act(() => getAllByRole('button')[0].focus());
    fireEvent.keyDown(getAllByRole('button')[0], { key: 'Escape' });
    expect(texts()).toEqual(['Sent']);
    expect(getAllByRole('listitem')[0].contains(document.activeElement)).toBe(true);
  });

  it('moves the focus to the list with the focus key', () => {
    const { notices, getByRole } = setup('F8');

    act(() => notices.show('Saved'));
    fireEvent.keyDown(document.body, { key: 'F8' });
    expect(document.activeElement).toBe(getByRole('list'));
  });

  it('lets go of an element that is removed, and takes the next one', () => {
    const { notices, getByRole, rerender, Toasts, pass, texts } = setup();

    act(() => notices.show('Saved'));
    fireEvent(getByRole('list'), new Event('pointerenter'));
    rerender(<Toasts open={false} />);
    pass(6_000);
    rerender(<Toasts />);
    expect(texts()).toEqual([]);

    act(() => notices.show('Sent'));
    fireEvent(getByRole('list'), new Event('pointerenter'));
    pass(60_000);
    expect(texts()).toEqual(['Sent']);
  });
});
