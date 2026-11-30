import { uniqueId } from '@telperion/js-utils/unique-id';
import { Listen, Request, type RequestOptions, type SingleRequestDecorator } from '@telperion/messenger';
import { from, isObservable, map, of, Subject, tap, type Observable, type OperatorFunction } from 'rxjs';
import { summarize } from './summarize';
import type { RealmWireEvent, WireEvent, WireKind, WireRealm, WireSide } from './wire-event';

type Recorder = (kind: WireKind, value?: unknown) => void;
type Method = (body: unknown) => unknown;

/**
 * Drop-in replacements for messenger's `@Request` and `@Listen` that record every step of a
 * request in {@link Wire.events$}: the call, what the handler received, and each value, error
 * and completion on both ends. They apply the original decorators and only observe them, so the
 * demos behave exactly as they would with the library alone; messenger itself has no hook for this.
 *
 * Events stay in the realm (window or worker) they happen in. The lab streams them to the docs page.
 */
export class Wire {
	static readonly #events$ = new Subject<WireEvent>();

	/** Every request step recorded in this realm; hot, nothing is replayed */
	static readonly events$: Observable<WireEvent> = Wire.#events$.asObservable();

	/** Labels events with the realm they were recorded in, before they are merged with other realms' */
	static inRealm(realm: WireRealm): OperatorFunction<WireEvent, RealmWireEvent> {
		return map((event) => ({ ...event, realm }));
	}

	/** messenger's `@Request`, recorded on the client side */
	static Request(path: string, options: RequestOptions & { single: true }): SingleRequestDecorator;
	static Request(path: string, options?: RequestOptions): MethodDecorator;
	static Request(path: string, options: RequestOptions = {}): MethodDecorator {
		const decorate = Request(path, options) as MethodDecorator;

		return ((target: object, key: string | symbol, descriptor: TypedPropertyDescriptor<Method>) => {
			const decorated = decorate(target, key, descriptor) ?? descriptor;
			const send = decorated.value as Method;

			decorated.value = function (this: unknown, body: unknown) {
				const record = Wire.#recorder('client', path);

				record('request', body);

				const response = send.call(this, body);

				// Watches the responses even when the caller never subscribes: they still arrive
				Wire.#asObservable(response).pipe(Wire.#recording(record)).subscribe({ error: () => undefined });

				return response;
			};

			return decorated;
		}) as MethodDecorator;
	}

	/** messenger's `@Listen`, recorded on the host side */
	static Listen(path?: string): MethodDecorator {
		const decorate = Listen(path);

		return ((target: object, key: string | symbol, descriptor: TypedPropertyDescriptor<Method>) => {
			const route = path ?? String(key);
			const handle = descriptor.value as Method;

			descriptor.value = function (this: unknown, body: unknown) {
				const record = Wire.#recorder('host', route);

				record('received', body);

				return Wire.#asObservable(Wire.#rethrowing(() => handle.call(this, body), record)).pipe(Wire.#recording(record));
			};

			return decorate(target, key, descriptor);
		}) as MethodDecorator;
	}

	static #recorder(side: WireSide, path: string): Recorder {
		const call = uniqueId('wire-call') as string;

		return (kind, value) =>
			Wire.#events$.next({
				id: uniqueId('wire-event') as string,
				call,
				at: performance.timeOrigin + performance.now(),
				side,
				kind,
				path,
				data: kind === 'complete' ? undefined : summarize(value),
			});
	}

	static #recording<T>(record: Recorder) {
		return tap<T>({
			next: (value) => record('value', value),
			error: (error) => record('error', error),
			complete: () => record('complete'),
		});
	}

	/** A handler's result the way `MessageHost` treats it: a Promise or an Observable, or a single value */
	static #asObservable(result: unknown): Observable<unknown> {
		if (isObservable(result)) return result;

		return result instanceof Promise ? from(result) : of(result);
	}

	/** A handler that throws synchronously is recorded, then throws on as it would unwrapped */
	static #rethrowing(handle: () => unknown, record: Recorder): unknown {
		try {
			return handle();
		} catch (error) {
			record('error', error);

			throw error;
		}
	}
}
