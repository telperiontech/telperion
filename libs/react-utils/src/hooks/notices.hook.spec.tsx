import { act, render } from '@testing-library/react';
import { createNotices, messages, noticesOf } from '@telperion/app-kit/notices';
import { StrictMode, useEffect, useLayoutEffect } from 'react';
import { renderToString } from 'react-dom/server';

import { useAction } from './action.hook';
import { useNotices } from './notices.hook';

describe('useNotices', () => {
  const setup = () => {
    const notices = createNotices(messages);
    const renders = jest.fn();
    const Toasts = ({ of = notices }: { of?: typeof notices }) => {
      renders();

      return <p>{useNotices(of).map(({ content }) => content.text).join(', ')}</p>;
    };

    return { notices, renders, Toasts };
  };

  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => void jest.useRealTimers());

  it('renders the notices and follows them', () => {
    const { notices, Toasts } = setup();

    notices.show('Saved');

    const { container } = render(<Toasts />, { wrapper: StrictMode });

    expect(container.textContent).toBe('Saved');
    act(() => notices.show('Sent'));
    expect(container.textContent).toBe('Saved, Sent');
    act(() => void jest.advanceTimersByTime(6_000));
    expect(container.textContent).toBe('');
  });

  it('renders a notice that is shown while the component mounts', () => {
    const { notices, Toasts } = setup();
    const Page = () => {
      useLayoutEffect(() => notices.show('Welcome'), []);

      return <Toasts />;
    };

    expect(render(<Page />).container.textContent).toBe('Welcome');
  });

  it('renders again only when the notices change', () => {
    const { notices, renders, Toasts } = setup();

    notices.show('Saved');
    render(<Toasts />);
    expect(renders).toHaveBeenCalledTimes(1);
    act(() => void jest.advanceTimersByTime(3_000));
    act(() => notices.dismiss(-1));
    expect(renders).toHaveBeenCalledTimes(1);
  });

  it('follows other notices when it gets them', () => {
    const { notices, Toasts } = setup();
    const others = createNotices(messages);
    const { container, rerender } = render(<Toasts />);

    others.show('Other');
    rerender(<Toasts of={others} />);
    act(() => notices.show('Saved'));
    expect(container.textContent).toBe('Other');
  });

  it('says what an action of a component has to say', async () => {
    const { notices, Toasts } = setup();
    const Page = () => {
      const saving = useAction((name: string) => (name ? Promise.resolve() : Promise.reject(new Error('No name'))));

      useEffect(() => {
        const following = notices.follow(noticesOf(saving, {
          success: 'Saved',
          failure: ({ error }) => ({ kind: 'error', text: (error as Error).message }),
        }));

        return () => following.unsubscribe();
      }, [saving.settled]);

      return <><button onClick={() => saving.run('Ada')} /><button onClick={() => saving.run('')} /><Toasts /></>;
    };
    const { container, getAllByRole } = render(<Page />);

    await act(async () => getAllByRole('button')[0].click());
    expect(container.textContent).toBe('Saved');
    await act(async () => getAllByRole('button')[1].click());
    expect(container.textContent).toBe('Saved, No name');
  });

  it('is empty on a server', () => {
    const { notices, Toasts } = setup();

    notices.show('Saved');
    expect(renderToString(<Toasts />)).toBe('<p></p>');
  });
});
