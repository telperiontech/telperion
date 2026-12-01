import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, EnvironmentInjector, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { Subject } from 'rxjs';

import { actionSignal } from './action-signal';
import type { ActionResult } from './action-signal.types';

interface Member {
  id: string;
}

/** Lets promises and fetcherSignal's 10 ms debounce settle. */
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('actionSignal', () => {
  let http: HttpTestingController;
  let injector: Injector;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    injector = TestBed.inject(Injector);
  });

  afterEach(() => http.verify());

  describe('request forms', () => {
    it('runs an Observable request and keeps its result', async () => {
      const add = actionSignal({ request: (id: string, client) => client.post<Member>('/api/members', { id }) }, injector);

      expect(add()).toBeUndefined();
      add.run('a');
      expect(add.pending()).toBe(true);
      expect(add.inputs()).toEqual(['a']);

      http.expectOne('/api/members').flush({ id: 'a' });
      await settle();

      expect(add()).toEqual({ id: 'a' });
      expect(add.pending()).toBe(false);
      expect(add.result()).toEqual({ input: 'a', value: { id: 'a' } });
      expect(add.error()).toBeNull();
    });

    it('runs a Promise request and fails on a rejection', async () => {
      const outcomes: ActionResult<number, number>[] = [];
      const double = actionSignal({
        request: (value: number) => (value < 0 ? Promise.reject(new Error('negative')) : Promise.resolve(value * 2)),
      }, injector);

      double.settled.subscribe(result => outcomes.push(result));
      double.run(2);
      await settle();
      double.run(-1);
      await settle();

      expect(double()).toBe(4);
      expect(double.message()).toBe('negative');
      expect(outcomes).toEqual([{ input: 2, value: 4 }, { input: -1, error: new Error('negative') }]);
    });

    it('runs a constructFetcher request and fails on the tuple error', async () => {
      const remove = actionSignal({ fetch: (id: string, fetcher) => fetcher.delete<void>(`/api/members/${id}`) }, injector);

      remove.run('a');
      http.expectOne('/api/members/a').flush(
        { message: ['id must be a UUID', 'member is the owner'] },
        { status: 400, statusText: 'Bad Request' },
      );
      await settle();

      expect(remove.error()).toBeInstanceOf(HttpErrorResponse);
      expect(remove.message()).toBe('id must be a UUID; member is the owner');

      remove.run('b');
      expect(remove.error()).toBeNull();
      http.expectOne('/api/members/b').flush(null);
      await settle();

      expect(remove.result()).toEqual({ input: 'b', value: null });
    });
  });

  describe('strategies', () => {
    it('ignores runs while one is in flight by default', async () => {
      const save = actionSignal({ request: (name: string, client) => client.post('/api/save', { name }) }, injector);

      save.run('a');
      save.run('b');

      http.expectOne('/api/save').flush({});
      await settle();

      expect(save.result()?.input).toBe('a');
    });

    it('queues runs with concat', async () => {
      const save = actionSignal({ strategy: 'concat', request: (name: string, client) => client.post(`/api/save/${name}`, null) }, injector);

      save.run('a');
      save.run('b');
      expect(save.inputs()).toEqual(['a']);

      http.expectOne('/api/save/a').flush({});
      await settle();
      expect(save.inputs()).toEqual(['b']);

      http.expectOne('/api/save/b').flush({});
      await settle();
      expect(save.pending()).toBe(false);
    });

    it('runs in parallel with merge and tracks every input', async () => {
      const remove = actionSignal({ strategy: 'merge', request: (id: string, client) => client.delete(`/api/members/${id}`) }, injector);

      remove.run('a');
      remove.run('b');
      expect(remove.inputs()).toEqual(['a', 'b']);

      http.expectOne('/api/members/b').flush(null);
      await settle();
      expect(remove.inputs()).toEqual(['a']);

      http.expectOne('/api/members/a').flush(null);
      await settle();
      expect(remove.inputs()).toEqual([]);
    });

    it('cancels the running request with switch', async () => {
      const search = actionSignal({ strategy: 'switch', request: (q: string, client) => client.post<string[]>('/api/search', { q }) }, injector);

      search.run('a');
      search.run('ab');
      expect(search.inputs()).toEqual(['ab']);

      const [first, second] = http.match('/api/search');
      expect(first.cancelled).toBe(true);
      second.flush(['abc']);
      await settle();

      expect(search()).toEqual(['abc']);
      expect(search.pending()).toBe(false);
    });
  });

  it('stays pending until the reloads have their values', async () => {
    const members = fetcherSignal<Member[]>({ url: '/api/members', fallback: [] }, injector);
    await settle();
    http.expectOne('/api/members').flush([]);

    const add = actionSignal({ request: (id: string, client) => client.post('/api/members', { id }), reloads: [members] }, injector);

    add.run('a');
    http.expectOne(request => request.method === 'POST').flush({});
    await settle();
    expect(add.pending()).toBe(true);

    http.expectOne(request => request.method === 'GET').flush([{ id: 'a' }]);
    await settle();

    expect(members()).toEqual([{ id: 'a' }]);
    expect(add.pending()).toBe(false);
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
  });

  it('forgets the result and the error on reset', async () => {
    const save = actionSignal({ request: () => Promise.reject(new Error('no')) }, injector);

    save.run();
    await settle();
    expect(save.message()).toBe('no');

    save.reset();
    expect(save.error()).toBeNull();
    expect(save.message()).toBeNull();
    expect(save.result()).toBeNull();
  });

  it('runs the inputs of the runs option', async () => {
    const submits = new Subject<string>();
    const save = actionSignal({ runs: submits, request: (name: string) => Promise.resolve(name.toUpperCase()) }, injector);

    submits.next('a');
    await settle();

    expect(save()).toBe('A');
  });

  it('words errors by status with messages, and falls back to describeHttpError', async () => {
    const remove = actionSignal({
      request: (id: string, client) => client.delete(`/api/boards/${id}`),
      messages: { 404: 'This board was deleted' },
    }, injector);

    remove.run('a');
    http.expectOne('/api/boards/a').flush({ message: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(remove.message()).toBe('This board was deleted');

    remove.run('b');
    http.expectOne('/api/boards/b').flush({ message: 'board is locked' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(remove.message()).toBe('board is locked');
  });

  it('still settles a succeeded run when a reload destroys its injector', async () => {
    const host = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const boards = fetcherSignal<string[]>({ url: '/api/boards', fallback: [] }, injector);
    await settle();
    http.expectOne('/api/boards').flush(['a']);

    const remove = actionSignal({ request: (id: string, client) => client.delete(`/api/boards/${id}`), reloads: [boards] }, host);
    const succeeded: unknown[] = [];
    remove.succeeded.subscribe(value => succeeded.push(value));

    remove.run('a');
    http.expectOne('/api/boards/a').flush(null);
    await settle();

    // The reload answers with a list that no longer shows the row holding the action
    host.destroy();
    http.expectOne('/api/boards').flush([]);
    await settle();

    expect(succeeded).toEqual([null]);

    remove.run('b');
    http.expectNone('/api/boards/b');
  });

  it('cancels the request in flight when its injector is destroyed', async () => {
    const child = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const save = actionSignal({ request: (name: string, client) => client.post('/api/save', { name }) }, child);

    save.run('a');

    const request = http.expectOne('/api/save');
    child.destroy();

    expect(request.cancelled).toBe(true);
  });
});
