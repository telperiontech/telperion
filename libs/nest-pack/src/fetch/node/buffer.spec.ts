import { Buffer as NodeBuffer } from 'node:buffer';

import { ValidationPipe } from '@nestjs/common';
import { IsString } from 'class-validator';

import { Buffer } from './buffer';
import { FetchBundling } from './fetch-bundling';

class Note {
  @IsString()
  text!: string;
}

describe('Buffer', () => {
  const text = 'çevik ✓ ~~~?>';

  it('is bytes', () => {
    expect(new Buffer(3)).toBeInstanceOf(Uint8Array);
  });

  it.each(['utf8', 'utf-8', 'hex', 'base64', 'base64url'] as const)('reads its bytes as %s, as Node does', encoding => {
    const bytes = new TextEncoder().encode(text);

    expect(new Buffer(bytes).toString(encoding)).toBe(NodeBuffer.from(bytes).toString(encoding));
  });

  it('reads UTF-8 by default', () => {
    expect(new Buffer(new TextEncoder().encode(text)).toString()).toBe(text);
  });

  it('is the global FetchBundling provides', async () => {
    const [[name, [, exported]]] = Object.entries(FetchBundling.nodeGlobals);

    expect(name).toBe('Buffer');
    expect((await import('./buffer'))[exported as 'Buffer']).toBe(Buffer);
  });

  describe('as the global Buffer', () => {
    beforeEach(() => vi.stubGlobal('Buffer', Buffer));
    afterEach(() => vi.unstubAllGlobals());

    it("lets Nest's ValidationPipe validate", async () => {
      const pipe = new ValidationPipe({ transform: true });
      const metadata = { type: 'body', metatype: Note } as const;

      await expect(pipe.transform({ text: 'hi' }, metadata)).resolves.toBeInstanceOf(Note);
      await expect(pipe.transform({ text: 1 }, metadata)).rejects.toMatchObject({ status: 400 });
    });
  });
});
