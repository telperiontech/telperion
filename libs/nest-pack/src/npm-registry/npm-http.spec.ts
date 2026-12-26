import { Readable } from 'node:stream';

import type { Request } from 'express';

import { NpmHttp } from './npm-http';

/** A request without `content-length`, as with `Transfer-Encoding: chunked` */
const chunked = (...chunks: string[]) => Object.assign(Readable.from(chunks.map(chunk => Buffer.from(chunk))), { get: () => undefined }) as unknown as Request;

describe('NpmHttp.readJson', () => {
  it('reads a body that comes in parts, also when a part ends within a character', async () => {
    const bytes = Buffer.from('{"name":"çay"}');
    const split = Object.assign(Readable.from([bytes.subarray(0, 10), bytes.subarray(10)]), { get: () => undefined }) as unknown as Request;

    await expect(NpmHttp.readJson(split, bytes.length)).resolves.toEqual({ name: 'çay' });
  });

  it('refuses a body that turns out too large with 413', async () => {
    await expect(NpmHttp.readJson(chunked('{"a":', '"123456"}'), 10)).rejects.toMatchObject({ status: 413, headers: { Connection: 'close' } });
  });

  it('refuses a body that is not JSON with 400', async () => {
    await expect(NpmHttp.readJson(chunked('nope'), 10)).rejects.toMatchObject({ status: 400 });
  });
});
