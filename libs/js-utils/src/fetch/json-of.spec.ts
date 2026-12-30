import { jsonOf } from './json-of';
import { ResponseError } from './response-error';

/**
 * An answer as `fetch` gives it, with the address it came from
 */
function answer(body: string | null, status = 200, url = 'https://api.example.com/projects?token=abc#top'): Response {
  return Object.defineProperty(new Response(body, { status }), 'url', { value: url });
}

describe('JSON Of Function', () => {
  it('should give the JSON of an answer', async () => {
    await expect(jsonOf(answer('{"id":1}'))).resolves.toEqual({ id: 1 });
  });

  it('should wait for the promise of an answer', async () => {
    await expect(jsonOf(Promise.resolve(answer('[1]', 201)))).resolves.toEqual([1]);
  });

  it('should give null for an empty body', async () => {
    await expect(jsonOf(answer(null, 204))).resolves.toBeNull();
  });

  it('should throw for a status outside 2xx, with what the server said', async () => {
    const error = await jsonOf(answer('{"message":"No such project"}', 404)).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(ResponseError);
    expect(error).toMatchObject({ name: 'ResponseError', status: 404, url: 'https://api.example.com/projects?token=abc#top', body: { message: 'No such project' } });
  });

  it('should name the status and the address in the message, not the query or the body', async () => {
    await expect(jsonOf(answer('secret', 500))).rejects.toThrow(/^Unexpected answer 500 from https:\/\/api\.example\.com\/projects$/);
    await expect(jsonOf(answer('secret', 500, ''))).rejects.toThrow(/^Unexpected answer 500$/);
  });

  it('should accept only the given status', async () => {
    await expect(jsonOf(answer('{"code":"taken"}', 409), { status: 409 })).resolves.toEqual({ code: 'taken' });
    await expect(jsonOf(answer('{}', 200), { status: 409 })).rejects.toMatchObject({ status: 200 });
  });

  it('should throw for a body that is not JSON, with its text and the cause', async () => {
    const error = await jsonOf(answer('<html>')).catch((thrown: unknown) => thrown);

    expect(error).toMatchObject({ message: 'Unexpected answer 200 from https://api.example.com/projects: not JSON', body: '<html>', cause: expect.any(SyntaxError) });
  });

  it('should keep the text of an unexpected answer that is not JSON', async () => {
    const error = await jsonOf(answer('Bad gateway', 502)).catch((thrown: unknown) => thrown);

    expect(error).toMatchObject({ message: 'Unexpected answer 502 from https://api.example.com/projects', body: 'Bad gateway' });
  });

  it('should pass on the error of a request that got no answer', async () => {
    const failed = new TypeError('fetch failed');

    await expect(jsonOf(Promise.reject(failed))).rejects.toBe(failed);
  });
});
