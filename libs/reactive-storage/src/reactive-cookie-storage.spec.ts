/**
 * @jest-environment jsdom
 */
import { firstValueFrom, take, toArray } from 'rxjs';
import { ReactiveCookieStorage } from './reactive-cookie-storage';

const cookieNames = () => document.cookie.split('; ').filter(Boolean).map((cookie) => cookie.slice(0, cookie.indexOf('=')));

describe('ReactiveCookieStorage', () => {
	const instances: ReactiveCookieStorage[] = [];
	const create = (appName = 'spec') => {
		const storage = new ReactiveCookieStorage(appName, { path: '/' });

		instances.push(storage);

		return storage;
	};

	afterEach(() => {
		instances.splice(0).forEach((storage) => storage.destroy());
		cookieNames().forEach((name) => (document.cookie = `${name}=; path=/; max-age=0`));
	});

	it('keeps simple names as they are, as earlier versions wrote them', async () => {
		await create('my-app').set('user_settings', 'theme', 'dark');

		expect(cookieNames()).toEqual(['my-app_user_settings']);
	});

	it.each(['user-settings', 'user.settings', 'user settings', 'a/b', 'semi;colon', '(paren)'])(
		'reads back a store named %j after a reload',
		async (storeName) => {
			await create().set(storeName, 'theme', 'dark');

			await expect(firstValueFrom(create().get(storeName, 'theme'))).resolves.toBe('dark');
		},
	);

	it('reads back stores of an app name with special characters', async () => {
		await create('my app.v2').set('prefs', 'theme', 'dark');

		expect(cookieNames()).toEqual(['my%20app.v2_prefs']);
		await expect(firstValueFrom(create('my app.v2').get('prefs', 'theme'))).resolves.toBe('dark');
	});

	it('keeps instances on the same cookies in step', async () => {
		const writer = create();
		const reader = create();
		const theme = reader.get('prefs', 'theme');

		await firstValueFrom(theme);
		await writer.set('prefs', 'theme', 'dark');

		await expect(firstValueFrom(theme)).resolves.toBe('dark');
	});

	it('writes onto the cookie as it is, not onto what the instance last saw', async () => {
		const storage = create();

		await storage.set('todos', 'items', ['a']);
		document.cookie = `spec_todos=${encodeURIComponent(JSON.stringify({ items: ['a', 'b'] }))}; path=/`;
		await storage.push('todos', 'items', 'c');

		await expect(firstValueFrom(storage.get('todos', 'items'))).resolves.toEqual(['a', 'b', 'c']);
	});

	describe('changes made by others (another tab, the server, plain document.cookie)', () => {
		const writeElsewhere = (theme: string) => (document.cookie = `spec_prefs=${encodeURIComponent(JSON.stringify({ theme }))}; path=/`);
		const removeElsewhere = () => (document.cookie = 'spec_prefs=; path=/; max-age=0');

		it('are noticed by reading the cookies again every second, where there is no Cookie Store API', async () => {
			const themes = firstValueFrom(create().get<string>('prefs', 'theme').pipe(take(3), toArray()));

			await new Promise((resolve) => setTimeout(resolve, 50)); // started listening
			writeElsewhere('dark');
			await new Promise((resolve) => setTimeout(resolve, 1100));
			removeElsewhere();

			await expect(themes).resolves.toEqual([undefined, 'dark', undefined]);
		});

		describe('with the Cookie Store API', () => {
			const cookieStore = new EventTarget();

			beforeAll(() => Object.assign(globalThis, { cookieStore }));
			afterAll(() => delete (globalThis as { cookieStore?: unknown }).cookieStore);

			it('are noticed at its change event', async () => {
				jest.useFakeTimers({ doNotFake: ['setTimeout', 'queueMicrotask', 'nextTick', 'setImmediate'] });

				const themes = firstValueFrom(create().get<string>('prefs', 'theme').pipe(take(3), toArray()));

				await new Promise((resolve) => setTimeout(resolve, 50)); // started listening
				writeElsewhere('dark');
				cookieStore.dispatchEvent(new Event('change'));
				await new Promise((resolve) => setTimeout(resolve, 50));
				removeElsewhere();
				cookieStore.dispatchEvent(new Event('change'));

				await expect(themes).resolves.toEqual([undefined, 'dark', undefined]);
				// No timer next to the event
				expect(jest.getTimerCount()).toBe(0);
				jest.useRealTimers();
			});
		});
	});

	it('stops looking for changes when destroyed', async () => {
		const storage = create();
		const themes: unknown[] = [];

		storage.get('prefs', 'theme').subscribe((theme) => themes.push(theme));
		await storage.set('prefs', 'theme', 'dark');
		storage.destroy();
		document.cookie = `spec_prefs=${encodeURIComponent(JSON.stringify({ theme: 'light' }))}; path=/`;
		await new Promise((resolve) => setTimeout(resolve, 1100));

		expect(themes).toEqual([undefined, 'dark']);
	});
});
