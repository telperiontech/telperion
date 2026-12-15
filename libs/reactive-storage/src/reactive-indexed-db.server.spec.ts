/**
 * @jest-environment node
 */
import { firstValueFrom } from 'rxjs';
import { IndexedDbUnavailableError } from '@telperion/dom-utils/indexed-db';

import { ReactiveIndexedDb } from './reactive-indexed-db';

// No fake IndexedDB here: Node, as in server-side rendering
describe('ReactiveIndexedDb without IndexedDB', () => {
  it('is empty and rejects writes', async () => {
    const storage = new ReactiveIndexedDb<'theme'>('ssr-app');

    expect(await firstValueFrom(storage.get('theme'))).toBeUndefined();
    await expect(storage.set('theme', '', 'dark')).rejects.toBeInstanceOf(IndexedDbUnavailableError);

    storage.destroy();
  });
});
