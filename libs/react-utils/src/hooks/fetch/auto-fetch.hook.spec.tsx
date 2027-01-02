import { act, renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

import AuthFetchProvider from '../auth-fetch/AuthFetch.context';
import { useAuthAutoFetch } from '../auth-fetch/auth-auto-fetch.hook';
import { useAutoFetch } from './auto-fetch.hook';

interface Sent {
  readonly url: string;
  readonly signal: AbortSignal;
  answer(value: string): Promise<void>;
}

const answered = (value: string) => ({ ok: true, headers: new Headers(), text: () => Promise.resolve(value) }) as Response;

describe.each([
  ['useAutoFetch', useAutoFetch],
  ['useAuthAutoFetch', useAuthAutoFetch],
] as const)('%s', (_, useHook) => {
  const original = globalThis.fetch;
  let sent: Sent[];

  beforeEach(() => {
    sent = [];
    globalThis.fetch = ((url: string, { signal }: { signal: AbortSignal }) =>
      new Promise<Response>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
        sent.push({ url, signal, answer: value => act(async () => resolve(answered(value))) });
      })) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = original;
  });

  const setup = async () => {
    const wrapper = ({ children }: PropsWithChildren) => <AuthFetchProvider token="token">{children}</AuthFetchProvider>;
    const hook = renderHook(({ q }) => useHook<string, undefined, undefined, { q: string }>('/books', { query: { q } }, 'initial', [q]), {
      initialProps: { q: 'a' },
      wrapper,
    });

    await act(async () => undefined);

    return { ...hook, search: (q: string) => act(async () => hook.rerender({ q })) };
  };

  it('aborts every load that a newer one replaces', async () => {
    const { result, search } = await setup();

    await search('ab');
    await search('abc');

    expect(sent.map(({ url }) => url)).toEqual(['/books?q=a', '/books?q=ab', '/books?q=abc']);
    expect(sent.map(({ signal }) => signal.aborted)).toEqual([true, true, false]);

    await sent[2].answer('newest');
    await sent[1].answer('stale');

    expect(result.current[0]).toBe('newest');
  });

  it('returns the abort of the load in flight', async () => {
    const { result } = await setup();

    act(() => result.current[2]());
    await sent[0].answer('late');

    expect(sent[0].signal.aborted).toBe(true);
    expect(result.current[0]).toBe('initial');
  });

  it('loads again on request', async () => {
    const { result } = await setup();

    await sent[0].answer('first');
    act(() => void result.current[1]());
    await sent[1].answer('second');

    expect(result.current[0]).toBe('second');
  });
});
