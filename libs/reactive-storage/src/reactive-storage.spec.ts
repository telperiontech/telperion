/**
 * @jest-environment jsdom
 */
import { firstValueFrom } from 'rxjs';
import { ReactiveWebStorage } from './reactive-web-storage';

/** The shared write methods of ReactiveStorage, run on localStorage */
describe('ReactiveStorage', () => {
	let storage: ReactiveWebStorage;

	beforeEach(() => {
		localStorage.clear();
		storage = new ReactiveWebStorage(localStorage, 'spec');
	});

	const read = (key = '') => firstValueFrom(storage.get('store', key));

	describe('patch', () => {
		it('merges properties into the stored object', async () => {
			await storage.set('store', '', { name: 'Ada', age: 36 });
			await storage.patch('store', '', { age: 37, email: 'ada@example.com' });

			await expect(read()).resolves.toEqual({ name: 'Ada', age: 37, email: 'ada@example.com' });
		});

		it('merges at a nested path', async () => {
			await storage.set('store', 'profile', { theme: 'light', lang: 'en' });
			await storage.patch('store', 'profile', { theme: 'dark' });

			await expect(read('profile')).resolves.toEqual({ theme: 'dark', lang: 'en' });
		});

		it('skips null and undefined properties instead of erasing stored ones', async () => {
			await storage.set('store', '', { name: 'Ada', age: 36 });
			await storage.patch('store', '', { name: null, age: undefined, email: 'ada@example.com' } as Record<string, unknown>);

			await expect(read()).resolves.toEqual({ name: 'Ada', age: 36, email: 'ada@example.com' });
		});

		it('starts a new object when there is none, or when the value is not an object', async () => {
			await storage.patch('store', 'a', { x: 1 });
			await storage.set('store', 'b', [1, 2]);
			await storage.patch('store', 'b', { y: 2 });

			await expect(read()).resolves.toEqual({ a: { x: 1 }, b: { y: 2 } });
		});
	});

	describe('drop', () => {
		it('removes an object item by content, whatever the key order', async () => {
			await storage.set('store', 'items', [{ id: 1, text: 'Buy milk' }, { id: 2, text: 'Walk the dog' }]);
			await storage.drop('store', 'items', { text: 'Buy milk', id: 1 });

			await expect(read('items')).resolves.toEqual([{ id: 2, text: 'Walk the dog' }]);
		});

		it('removes only the first match', async () => {
			await storage.set('store', 'tags', ['a', 'b', 'a']);
			await storage.drop('store', 'tags', 'a');

			await expect(read('tags')).resolves.toEqual(['b', 'a']);
		});

		it('matches the item as it would be stored, ignoring undefined properties', async () => {
			await storage.set('store', 'items', [{ id: 1 }]);
			await storage.drop('store', 'items', { id: 1, note: undefined });

			await expect(read('items')).resolves.toEqual([]);
		});

		it('does nothing when no item matches or there is no array', async () => {
			await storage.set('store', 'items', [{ id: 1 }]);
			await storage.drop('store', 'items', { id: 2 });
			await storage.drop('store', 'missing', 'x');

			await expect(read()).resolves.toEqual({ items: [{ id: 1 }] });
		});
	});

	describe('writes that change nothing', () => {
		// Writes run one at a time across instances: a write that hung would hold up every later one
		const quickly = <T>(write: Promise<T>) => Promise.race([write, new Promise((_, reject) => setTimeout(() => reject(new Error('still waiting')), 200))]);

		it('resolves at once when deleting a store that does not exist', async () => {
			await expect(quickly(storage.delete('missing'))).resolves.toBeUndefined();
			await expect(quickly(storage.set('store', 'name', 'Ada'))).resolves.toBeUndefined();

			await expect(read('name')).resolves.toBe('Ada');
		});

		it('resolves at once when deleting a property that does not exist', async () => {
			await storage.set('store', 'name', 'Ada');

			await expect(quickly(storage.delete('store', 'profile.theme'))).resolves.toBeUndefined();
			await expect(read()).resolves.toEqual({ name: 'Ada' });
		});

		it('emits nothing when the whole store is written with the same content', async () => {
			await storage.set('store', '', { name: 'Ada', tags: ['a'] });

			const emissions: unknown[] = [];
			const subscription = storage.get('store').subscribe((store) => emissions.push(store));

			await expect(quickly(storage.set('store', '', { tags: ['a'], name: 'Ada', note: undefined }))).resolves.toBeUndefined();
			subscription.unsubscribe();

			expect(emissions).toHaveLength(1);
		});
	});

	describe('set', () => {
		it('keeps arrays on the way to a path', async () => {
			await storage.set('store', 'items', ['a', 'b']);
			await storage.set('store', 'items.1', 'c');

			await expect(read('items')).resolves.toEqual(['a', 'c']);
		});

		it('stores the value as JSON, not the object passed in', async () => {
			const value = { name: 'Ada', note: undefined };

			await storage.set('store', '', value);

			await expect(read()).resolves.toEqual({ name: 'Ada' });
			expect(Object.isFrozen(value)).toBe(false);
		});
	});
});
