/**
 * @jest-environment jsdom
 */
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import type { ReactiveStorageLookup } from './reactive-storage';
import { ReactiveWebStorage } from './reactive-web-storage';

/** Reading a store whose key changes over time: `lookup()`, and `get()` with an Observable key */
describe('ReactiveStorage key changes', () => {
	let storage: ReactiveWebStorage;

	beforeEach(async () => {
		localStorage.clear();
		storage = new ReactiveWebStorage(localStorage, 'spec');
		await storage.set('device', '', { alice: { id: 'id-alice' }, bob: { id: 'id-bob' } });
	});

	describe('lookup', () => {
		it('reads any key of the store as it is now', async () => {
			const read = await firstValueFrom(storage.lookup('device'));

			expect(read('alice.id')).toBe('id-alice');
			expect(read('bob.id')).toBe('id-bob');
			expect(read('carol.id')).toBeUndefined();
			expect(read()).toEqual({ alice: { id: 'id-alice' }, bob: { id: 'id-bob' } });
		});

		it('emits a new lookup when the store changes', async () => {
			const lookups: ReactiveStorageLookup[] = [];
			const subscription = storage.lookup('device').subscribe((read) => lookups.push(read));

			await storage.set('device', 'bob.id', 'id-bob-2');
			subscription.unsubscribe();

			expect(lookups.map((read) => read('bob.id'))).toEqual(['id-bob', 'id-bob-2']);
		});

		it('does not emit when another store changes', async () => {
			const lookups: ReactiveStorageLookup[] = [];
			const subscription = storage.lookup('device').subscribe((read) => lookups.push(read));

			await storage.set('settings', 'theme', 'dark');
			subscription.unsubscribe();

			expect(lookups).toHaveLength(1);
		});

		it('emits at once, synchronously, once the storage has answered', async () => {
			await firstValueFrom(storage.lookup('device'));

			let read: ReactiveStorageLookup | undefined;

			storage.lookup('device').subscribe((latest) => (read = latest)).unsubscribe();

			expect(read?.('alice.id')).toBe('id-alice');
		});
	});

	describe('get with an Observable key', () => {
		it('follows the key: each value belongs to the latest key', async () => {
			const key$ = new BehaviorSubject('alice.id');
			const values: unknown[] = [];
			const subscription = storage.get('device', key$).subscribe((value) => values.push(value));
			await firstValueFrom(storage.lookup('device'));

			key$.next('bob.id');
			key$.next('carol.id');
			subscription.unsubscribe();

			expect(values).toEqual(['id-alice', 'id-bob', undefined]);
		});

		it('gives the new key\'s value in the same task as the key changes', async () => {
			const key$ = new BehaviorSubject('alice.id');
			let latest: unknown;
			const subscription = storage.get('device', key$).subscribe((value) => (latest = value));
			await firstValueFrom(storage.lookup('device'));

			key$.next('bob.id');

			expect(latest).toBe('id-bob');
			subscription.unsubscribe();
		});

		it('still emits the changes of the current key\'s value', async () => {
			const values: unknown[] = [];
			const subscription = storage.get('device', new BehaviorSubject('bob.id')).subscribe((value) => values.push(value));

			await storage.set('device', 'bob.id', 'id-bob-2');
			await storage.set('device', 'alice.id', 'id-alice-2');
			subscription.unsubscribe();

			expect(values).toEqual(['id-bob', 'id-bob-2']);
		});

		it('takes a Promise of the key', async () => {
			await expect(firstValueFrom(storage.get('device', Promise.resolve('alice.id')))).resolves.toBe('id-alice');
		});
	});
});
