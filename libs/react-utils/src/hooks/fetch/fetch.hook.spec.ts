import { renderHook } from '@testing-library/react';

import { type BodyType, useFetch } from './fetch.hook';

describe('useFetch', () => {
  const original = globalThis.fetch;
  const fetched = jest.fn();

  beforeEach(() => {
    fetched.mockReset().mockResolvedValue({ ok: true, headers: new Headers(), text: () => Promise.resolve('') });
    globalThis.fetch = fetched;
  });

  afterAll(() => {
    globalThis.fetch = original;
  });

  const send = async (body?: BodyType) => {
    const { result } = renderHook(() => useFetch<string, BodyType>('/items', { method: 'POST' }));

    await result.current({ body });

    const [, init] = fetched.mock.calls[0] as [string, { body: unknown; headers: Headers }];

    return { body: init.body, type: init.headers.get('Content-Type'), accept: init.headers.get('Accept') };
  };

  it.each<[string, BodyType, string]>([
    ['an object', { name: 'Ada' }, '{"name":"Ada"}'],
    ['an array', [1, 2], '[1,2]'],
  ])('sends %s as JSON', async (_, body, json) => {
    expect(await send(body)).toEqual({ body: json, type: 'application/json', accept: 'application/json' });
  });

  it.each<[string, BodyType]>([
    ['a string', '{"name":"Ada"}'],
    ['a typed array', new Uint8Array([1, 2])],
    ['an ArrayBuffer', new ArrayBuffer(2)],
    ['a Blob', new Blob(['a'])],
    ['a FormData', new FormData()],
    ['a URLSearchParams', new URLSearchParams('a=1')],
  ])('sends %s as it is', async (_, body) => {
    const sent = await send(body);

    expect(sent.body).toBe(body);
    expect(sent.type).toBeNull();
  });

  it.each([null, undefined])('sends no body and no content type for %s', async body => {
    expect(await send(body)).toEqual({ body, type: null, accept: 'application/json' });
  });
});
