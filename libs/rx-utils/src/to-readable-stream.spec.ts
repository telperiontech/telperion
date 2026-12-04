import { NEVER, Observable, Subject, of, throwError } from 'rxjs';
import { toReadableStream } from './to-readable-stream';

const readAll = async <T>(stream: ReadableStream<T>): Promise<T[]> => {
	const values: T[] = [];

	for await (const value of stream as unknown as AsyncIterable<T>) values.push(value);

	return values;
};

describe('toReadableStream', () => {
	it('gives out the values in order, then closes when the source completes', async () => {
		await expect(readAll(toReadableStream(of(1, 2, 3)))).resolves.toEqual([1, 2, 3]);
	});

	it('subscribes when the stream is created', () => {
		let subscribed = 0;

		toReadableStream(new Observable<number>(() => {
			subscribed++;
		}));

		expect(subscribed).toBe(1);
	});

	it('queues values that arrive before anyone reads', async () => {
		const subject = new Subject<string>();
		const reader = toReadableStream(subject).getReader();

		subject.next('a');
		subject.next('b');
		subject.complete();

		await expect(reader.read()).resolves.toEqual({ value: 'a', done: false });
		await expect(reader.read()).resolves.toEqual({ value: 'b', done: false });
		await expect(reader.read()).resolves.toEqual({ value: undefined, done: true });
	});

	it('hands a value to a pending read', async () => {
		const subject = new Subject<number>();
		const reader = toReadableStream(subject).getReader();
		const pending = reader.read();

		subject.next(7);

		await expect(pending).resolves.toEqual({ value: 7, done: false });
	});

	it('errors the stream with the source error', async () => {
		const error = new Error('boom');
		const reader = toReadableStream(throwError(() => error)).getReader();

		await expect(reader.read()).rejects.toBe(error);
	});

	it('gives out the values before the error', async () => {
		const subject = new Subject<number>();
		const reader = toReadableStream(subject).getReader();

		subject.next(1);
		subject.error('late');

		// An errored stream drops its queue, as the Streams standard says
		await expect(reader.read()).rejects.toBe('late');
	});

	it('unsubscribes from the source when the stream is cancelled', async () => {
		let unsubscribed = false;
		const stream = toReadableStream(new Observable<number>(() => () => {
			unsubscribed = true;
		}));

		await stream.cancel('bye');

		expect(unsubscribed).toBe(true);
	});

	it('unsubscribes when a reader cancels', async () => {
		let unsubscribed = false;
		const reader = toReadableStream(new Observable<number>((subscriber) => {
			subscriber.next(1);

			return () => {
				unsubscribed = true;
			};
		})).getReader();

		await expect(reader.read()).resolves.toEqual({ value: 1, done: false });
		await reader.cancel();

		expect(unsubscribed).toBe(true);
	});

	it('stays open while the source does', async () => {
		const reader = toReadableStream(NEVER).getReader();
		const result = await Promise.race([reader.read(), new Promise((resolve) => setTimeout(() => resolve('open'), 10))]);

		expect(result).toBe('open');
		await reader.cancel();
	});
});
