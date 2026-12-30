import { act, render } from '@testing-library/react';
import { createSession } from '@telperion/app-kit/session';
import { renderToString } from 'react-dom/server';
import { BehaviorSubject, defer } from 'rxjs';

import { useSession } from './session.hook';

interface Grant {
  readonly user: string;
}

describe('useSession', () => {
  const setup = () => {
    const saved$ = new BehaviorSubject<Grant | null>(null);
    const reads = jest.fn(() => saved$);
    const session = createSession({
      source: { data$: defer(reads), write: (data: Grant | null) => saved$.next(data) },
      identity: ({ user }) => user,
    });
    const Account = () => {
      const state = useSession(session);

      return <p>{state.status === 'active' ? state.data.user : state.status}</p>;
    };

    return { session, reads, Account };
  };

  it('renders the session and follows it', async () => {
    const { session, reads, Account } = setup();
    const { container } = render(<Account />);

    expect(container.textContent).toBe('none');
    await act(() => session.start({ user: 'ada' }));
    expect(container.textContent).toBe('ada');
    await act(() => session.end());
    expect(container.textContent).toBe('none');
    expect(reads).toHaveBeenCalledTimes(1);
  });

  it('is unknown on a server, which reads nothing', () => {
    const { reads, Account } = setup();

    expect(renderToString(<Account />)).toBe('<p>unknown</p>');
    expect(reads).not.toHaveBeenCalled();
  });
});
