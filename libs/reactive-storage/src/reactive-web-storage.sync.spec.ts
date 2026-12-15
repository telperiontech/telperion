/**
 * @jest-environment jsdom
 */
import { filter, firstValueFrom, take, toArray } from 'rxjs';
import { ReactiveWebStorage } from './reactive-web-storage';

/** What another tab or frame does: it writes to the storage, and the browser reports it with a `storage` event */
const elsewhere = {
	set(key: string, value: unknown, storage: Storage = localStorage) {
		storage.setItem(key, JSON.stringify(value));
		window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(value), storageArea: storage }));
	},
	remove(key: string, storage: Storage = localStorage) {
		storage.removeItem(key);
		window.dispatchEvent(new StorageEvent('storage', { key, newValue: null, storageArea: storage }));
	},
	clear(storage: Storage = localStorage) {
		storage.clear();
		window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: storage }));
	},
};
/** Enough time for a change to reach the subscribers */
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('ReactiveWebStorage in step with other instances', () => {
	const instances: ReactiveWebStorage[] = [];
	const create = (storage: Storage = localStorage, appName = 'spec') => {
		const instance = new ReactiveWebStorage(storage, appName);

		instances.push(instance);

		return instance;
	};

	beforeEach(() => {
		localStorage.clear();
		sessionStorage.clear();
	});

	afterEach(() => instances.splice(0).forEach((instance) => instance.destroy()));

	describe('in the same page', () => {
		it('emits the writes of another instance on the same storage and app', async () => {
			const writer = create();
			const names = firstValueFrom(create().get<string>('user', 'name').pipe(take(3), toArray()));

			await writer.set('user', 'name', 'Ada');
			await writer.delete('user');

			await expect(names).resolves.toEqual([undefined, 'Ada', undefined]);
		});

		it('emits a write once, to the instance that made it too', async () => {
			const storage = create();
			const names: unknown[] = [];

			storage.get('user', 'name').subscribe((name) => names.push(name));
			await storage.set('user', 'name', 'Ada');
			await settled();

			expect(names).toEqual([undefined, 'Ada']);
		});

		it('keeps other apps and other storages apart', async () => {
			const names: unknown[] = [];

			create().get('user', 'name').subscribe((name) => names.push(name));
			await create(localStorage, 'other').set('user', 'name', 'Grace');
			await create(sessionStorage).set('user', 'name', 'Hedy');
			await settled();

			expect(names).toEqual([undefined]);
		});
	});

	describe('across tabs and frames', () => {
		it('emits what another document wrote and removed', async () => {
			const names = firstValueFrom(create().get<string>('user', 'name').pipe(take(3), toArray()));

			await settled(); // started listening
			elsewhere.set('spec/user', { name: 'Ada' });
			await settled();
			elsewhere.remove('spec/user');

			await expect(names).resolves.toEqual([undefined, 'Ada', undefined]);
		});

		it('drops every store when another document clears the storage', async () => {
			const storage = create();

			await storage.set('user', 'name', 'Ada');
			await storage.set('settings', 'theme', 'dark');

			const cleared = firstValueFrom(storage.get('settings').pipe(filter((settings) => settings === undefined)));

			elsewhere.clear();

			await expect(cleared).resolves.toBeUndefined();
			await expect(firstValueFrom(storage.get('user'))).resolves.toBeUndefined();
		});

		it('ignores the events of other apps and of the other storage', async () => {
			const names: unknown[] = [];

			create().get('user', 'name').subscribe((name) => names.push(name));
			await settled();
			elsewhere.set('other/user', { name: 'Grace' });
			// The same key in sessionStorage: this instance is on localStorage
			elsewhere.set('spec/user', { name: 'Hedy' }, sessionStorage);
			await settled();

			expect(names).toEqual([undefined]);
		});

		it('writes onto what is saved, not onto what the instance last saw', async () => {
			const storage = create();

			await storage.set('todos', 'items', ['a']);
			// Another tab wrote, and its event has not arrived yet
			localStorage.setItem('spec/todos', JSON.stringify({ items: ['a', 'b'] }));
			await storage.push('todos', 'items', 'c');

			expect(JSON.parse(localStorage.getItem('spec/todos')!)).toEqual({ items: ['a', 'b', 'c'] });
			await expect(firstValueFrom(storage.get('todos', 'items'))).resolves.toEqual(['a', 'b', 'c']);
		});

		it('stops listening when destroyed', async () => {
			const storage = create();
			const names: unknown[] = [];

			storage.get('user', 'name').subscribe((name) => names.push(name));
			await settled();
			storage.destroy();
			elsewhere.set('spec/user', { name: 'Ada' });
			await settled();

			expect(names).toEqual([undefined]);
		});
	});

	describe('with Web Locks', () => {
		const requested: string[] = [];
		/** Runs one task at a time per name, like `navigator.locks` */
		const held = new Map<string, Promise<unknown>>();
		const locks = {
			request<T>(name: string, task: () => Promise<T>): Promise<T> {
				const turn = (held.get(name) ?? Promise.resolve()).then(task);

				requested.push(name);
				held.set(name, turn.catch(() => undefined));

				return turn;
			},
		};

		beforeAll(() => Object.defineProperty(navigator, 'locks', { value: locks, configurable: true }));
		afterAll(() => delete (navigator as { locks?: unknown }).locks);
		beforeEach(() => requested.splice(0));

		it('writes under a lock named after the app and the store', async () => {
			await create().set('user', 'name', 'Ada');

			expect(requested).toEqual(['@telperion/reactive-storage/web/spec/user']);
			expect(JSON.parse(localStorage.getItem('spec/user')!)).toEqual({ name: 'Ada' });
		});

		it('reads the store once it holds the lock, so a write that waited sees the one before it', async () => {
			const storage = create();
			// Another tab holds the lock, and adds an item before it lets go
			const other = locks.request('@telperion/reactive-storage/web/spec/todos', async () => {
				await settled();
				localStorage.setItem('spec/todos', JSON.stringify({ items: ['theirs'] }));
			});

			await Promise.all([other, storage.push('todos', 'items', 'mine')]);

			expect(JSON.parse(localStorage.getItem('spec/todos')!)).toEqual({ items: ['theirs', 'mine'] });
		});
	});
});
