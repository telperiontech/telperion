import { currentValue } from '@telperion/rx-utils/current-value';
import { BehaviorSubject } from 'rxjs';

import { createSession } from '../create-session';
import { sessionFetch } from './session-fetch';

interface Grant {
  readonly user: string;
  readonly token: string;
}

describe('sessionFetch', () => {
  const setup = (answer: (request: Request) => Response, renew: () => Promise<Grant | null> = async () => ({ user: 'ada', token: 'new' }), saved: Grant | null = { user: 'ada', token: 'old' }) => {
    const saved$ = new BehaviorSubject(saved);
    const session = createSession({
      source: { data$: saved$, write: (data: Grant | null) => saved$.next(data) },
      identity: ({ user }) => user,
      renew,
      facets: { recentSignIn: () => ({ fresh: true }) },
    });
    const sent: [string | null, string][] = [];
    const api = sessionFetch(session, {
      token: ({ token }) => token,
      readRefusal: ({ status, code }) => (code === 'recent_sign_in_required' ? 'recentSignIn' : status === 401 ? 'session' : undefined),
      fetch: async request => {
        sent.push([request.headers.get('Authorization'), await request.clone().text()]);

        return answer(request);
      },
    });

    return { api, sent, state: () => currentValue(session.state$, null) };
  };
  const url = 'https://api.example.com/items';
  const onlyNew = (request: Request) => new Response('{}', { status: request.headers.get('Authorization') === 'Bearer new' ? 200 : 401 });

  it('sends again with a renewed token, body included', async () => {
    const { api, sent } = setup(onlyNew);

    expect((await api(url, { method: 'POST', body: 'hello' })).status).toBe(200);
    expect(sent).toEqual([['Bearer old', 'hello'], ['Bearer new', 'hello']]);
  });

  it('gives the refused answer when the session is over', async () => {
    const { api, state } = setup(onlyNew, async () => null);
    const response = await api(url);

    expect([response.status, await response.text()]).toEqual([401, '{}']);
    expect(state()).toMatchObject({ status: 'none', ended: 'refused' });
  });

  it('rejects when the session cannot be renewed now', async () => {
    const { api, state } = setup(onlyNew, () => Promise.reject(new Error('offline')));

    await expect(api(url)).rejects.toThrow('offline');
    expect(state()).toMatchObject({ status: 'active' });
  });

  it('tells which facet is missing and sends nothing again', async () => {
    const { api, sent, state } = setup(() => Response.json({ code: 'recent_sign_in_required' }, { status: 401 }));

    state();
    await vi.waitFor(() => expect(state()).toMatchObject({ facets: { recentSignIn: { fresh: true } } }));
    expect(await (await api(url)).json()).toEqual({ code: 'recent_sign_in_required' });
    expect(sent).toHaveLength(1);
    expect(state()).toMatchObject({ status: 'active', facets: { recentSignIn: null } });
  });

  it('passes other failures on, and sends without a token when there is no session', async () => {
    const { api, sent } = setup(() => new Response(null, { status: 503 }), undefined, null);

    expect((await api(url)).status).toBe(503);
    expect(sent).toEqual([[null, '']]);
  });
});
