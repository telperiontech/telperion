import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, EnvironmentInjector, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { EMPTY, filter, finalize, of, Subject, take, throwError } from 'rxjs';

import { actionSignal } from './action-signal';
import type { ActionResult } from './action-signal.types';

/** Lets promises and fetcherSignal's 10 ms debounce settle. */
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('actionSignal without HttpClient', () => {
  let injector: EnvironmentInjector;

  // HttpClient is `providedIn: 'root'`, so an injector under TestBed's root would still find it:
  // this one has no root above it, as in an app (or a spec) built without HttpClient
  beforeEach(() => {
    injector = createEnvironmentInjector([], Injector.NULL as EnvironmentInjector);
  });

  afterEach(() => injector.destroy());

  it('has no HttpClient to inject', () => {
    expect(() => injector.get(HttpClient)).toThrow(/HttpClient/);
  });

  describe('request that reads no context', () => {
    it('is created and runs without HttpClient', async () => {
      const double = actionSignal({ request: (value: number) => Promise.resolve(value * 2) }, injector);

      double.run(2);
      expect(double.pending()).toBe(true);
      await settle();

      expect(double()).toBe(4);
      expect(double.result()).toEqual({ input: 2, value: 4 });
      expect(double.pending()).toBe(false);
    });

    it('fails the run on a rejection and words its message', async () => {
      const denied = new DOMException('Permission denied', 'NotAllowedError');
      const media = actionSignal({ request: (_: MediaStreamConstraints) => Promise.reject(denied) }, injector);

      media.run({ video: true });
      await settle();

      expect(media.error()).toBe(denied);
      expect(media.message()).toBe('Permission denied');
      expect(media()).toBeUndefined();
    });

    it('fails the run on an Observable error, also a string one', async () => {
      const save = actionSignal({ request: (_: void) => throwError(() => 'Database is closed') }, injector);

      save.run();
      await settle();

      expect(save.error()).toBe('Database is closed');
      expect(save.message()).toBe('Database is closed');
    });

    it('takes the last value, and undefined when nothing is emitted', async () => {
      const outcomes: ActionResult<boolean, number>[] = [];
      const count = actionSignal({ request: (empty: boolean) => (empty ? EMPTY : of(1, 2, 3)) }, injector);

      count.settled.subscribe(result => outcomes.push(result));
      count.run(false);
      await settle();
      count.run(true);
      await settle();

      expect(outcomes).toEqual([{ input: false, value: 3 }, { input: true, value: undefined }]);
    });

    it('emits successes only on succeeded', async () => {
      const values: unknown[] = [];
      const save = actionSignal({ request: (fail: boolean) => (fail ? Promise.reject(new Error('no')) : Promise.resolve('ok')) }, injector);

      save.succeeded.subscribe(value => values.push(value));
      save.run(true);
      await settle();
      save.run(false);
      await settle();

      expect(values).toEqual(['ok']);
      expect(save.message()).toBeNull();
    });
  });

  describe('request that reads the context', () => {
    it('is created without HttpClient, and a run that reads http fails with the injector error', async () => {
      const save = actionSignal({ request: (name: string, { http }) => http.post('/api/save', { name }) }, injector);

      save.run('a');
      await settle();

      expect(save.pending()).toBe(false);
      expect(save.error()).toBeInstanceOf(Error);
      expect(save.message()).toContain('HttpClient');

      // Every later run fails the same way
      save.reset();
      save.run('b');
      await settle();
      expect(save.message()).toContain('HttpClient');
    });

    it('fails a run that reads the fetcher', async () => {
      const save = actionSignal({
        request: async (name: string, { fetcher }) => {
          const [error, value] = await fetcher.post<string>('/api/save', { name });

          if (error) throw error;

          return value;
        },
      }, injector);

      save.run('a');
      await settle();

      expect(save.message()).toContain('HttpClient');
    });

    it('resolves the context only for the runs that read it', async () => {
      const save = actionSignal({
        request: (remote: boolean, context) => (remote ? context.http.post('/api/save', null) : Promise.resolve('local')),
      }, injector);

      save.run(false);
      await settle();
      expect(save()).toBe('local');

      save.run(true);
      await settle();
      expect(save.message()).toContain('HttpClient');
      expect(save()).toBe('local');
    });
  });

  describe('strategies', () => {
    /** A request whose runs each end with the first answer meant for them, when the test sends it */
    function controlledRequest() {
      const answers = new Subject<string>();
      const request = (input: string) => answers.pipe(filter(answer => answer.startsWith(input)), take(1));

      return { answers, request };
    }

    it('ignores runs while one is in flight by default', async () => {
      const { answers, request } = controlledRequest();
      const save = actionSignal({ request }, injector);

      save.run('a');
      save.run('b');
      expect(save.inputs()).toEqual(['a']);

      answers.next('a!');
      await settle();

      expect(save.result()).toEqual({ input: 'a', value: 'a!' });
      expect(save.pending()).toBe(false);
    });

    it('queues runs with concat', async () => {
      const { answers, request } = controlledRequest();
      const save = actionSignal({ strategy: 'concat', request }, injector);

      save.run('a');
      save.run('b');
      expect(save.inputs()).toEqual(['a']);

      answers.next('a!');
      await settle();
      expect(save.inputs()).toEqual(['b']);

      answers.next('b!');
      await settle();
      expect(save()).toBe('b!');
      expect(save.pending()).toBe(false);
    });

    it('runs in parallel with merge and tracks every input', async () => {
      const { answers, request } = controlledRequest();
      const save = actionSignal({ strategy: 'merge', request }, injector);

      save.run('a');
      save.run('b');
      expect(save.inputs()).toEqual(['a', 'b']);

      answers.next('b!');
      await settle();
      expect(save.inputs()).toEqual(['a']);

      answers.next('a!');
      await settle();
      expect(save.inputs()).toEqual([]);
    });

    it('cancels the running request with switch', async () => {
      const answers = new Subject<string>();
      const cancelled: string[] = [];
      const search = actionSignal({
        strategy: 'switch',
        request: (q: string) => answers.pipe(finalize(() => cancelled.push(q))),
      }, injector);
      const outcomes: unknown[] = [];
      search.settled.subscribe(result => outcomes.push(result));

      search.run('a');
      search.run('ab');
      expect(cancelled).toEqual(['a']);
      expect(search.inputs()).toEqual(['ab']);

      answers.next('abc');
      answers.complete();
      await settle();

      expect(search()).toBe('abc');
      expect(outcomes).toEqual([{ input: 'ab', value: 'abc' }]);
    });
  });
});

describe('actionSignal request without context, with reloads', () => {
  let http: HttpTestingController;
  let injector: Injector;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    injector = TestBed.inject(Injector);
  });

  afterEach(() => http.verify());

  it('stays pending until the reloads have their values', async () => {
    const devices = fetcherSignal<string[]>({ url: '/api/devices', fallback: [] }, injector);
    await settle();
    http.expectOne('/api/devices').flush([]);

    const pair = actionSignal({ request: (id: string) => Promise.resolve(id), reloads: [devices] }, injector);

    pair.run('a');
    await settle();
    expect(pair.pending()).toBe(true);

    http.expectOne('/api/devices').flush(['a']);
    await settle();

    expect(devices()).toEqual(['a']);
    expect(pair.pending()).toBe(false);
    expect(pair()).toBe('a');
  });
});

describe('actionSignal request result type', () => {
  it('rejects a request that returns a fetcher tuple, and accepts other tuples', () => {
    const injector = createEnvironmentInjector([], Injector.NULL as EnvironmentInjector);

    // @ts-expect-error A failed call would resolve with the tuple and pass as a success
    actionSignal({ request: (id: string, { fetcher }) => fetcher.delete<void>(`/api/members/${id}`) }, injector);

    actionSignal({
      request: async (id: string, { fetcher }) => {
        const [error, value] = await fetcher.get<string>(`/api/members/${id}`);

        if (error) throw error;

        return value;
      },
    }, injector);
    actionSignal({ request: (_: void) => Promise.resolve<[string | null, number | null]>(['a', null]) }, injector);
    actionSignal({ request: (_: void) => Promise.resolve<[string, number]>(['a', 1]) }, injector);

    injector.destroy();
  });
});
