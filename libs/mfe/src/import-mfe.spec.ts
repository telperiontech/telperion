import { importMfe } from './import-mfe';

describe('importMfe', () => {
  /** A module that says where it was loaded from; `//` takes what is added to the address */
  const module = (name: string, code = '') => `data:text/javascript,${code}export const bootstrap=()=>import.meta.url;/*${name}*///`;
  const addressOf = async (url: string, signal?: AbortSignal) => ((await importMfe(url, { signal })).bootstrap as unknown as () => string)();

  it('loads a module, always from the same address', async () => {
    const url = module('healthy');

    expect(await addressOf(url)).toBe(url);
    expect(await addressOf(url)).toBe(url);
  });

  it('asks for another address after a failure, and keeps the one that worked', async () => {
    const url = module('broken', "if(!import.meta.url.includes('ret'+'ry=2'))throw(new(Error)('offline'));");

    await expect(importMfe(url)).rejects.toThrow('offline');
    await expect(importMfe(url)).rejects.toThrow('offline');
    expect(await addressOf(url)).toMatch(/\?retry=2$/);
    expect(await addressOf(url)).toMatch(/\?retry=2$/);
  });

  it('does so too when the remote failed later, but not when the person left', async () => {
    const url = module('late');
    const [left, failed] = [new AbortController(), new AbortController()];

    await importMfe(url, left);
    left.abort();
    expect(await addressOf(url)).toBe(url);

    await importMfe(url, failed);
    failed.abort(new Error('The remote failed', { cause: new Error('broken') }));
    expect(await addressOf(url)).toMatch(/\?retry=1$/);
  });
});
