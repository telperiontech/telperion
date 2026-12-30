import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, EnvironmentInjector, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { errorNamed, errorOf } from '@telperion/js-utils/error';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { httpErrors, provideErrorMessages } from '@telperion/ng-pack/utils';
import { Subject } from 'rxjs';

import { actionSignal } from './action-signal';
import type { ActionResult } from './action-signal.types';

interface Member {
  id: string;
}

/** Lets promises and fetcherSignal's 10 ms debounce settle. */
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('actionSignal', () => {
  let backend: HttpTestingController;
  let injector: Injector;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
    injector = TestBed.inject(Injector);
  });

  afterEach(() => backend.verify());

  describe('request forms', () => {
    it('runs an Observable request and keeps its result', async () => {
      const add = actionSignal({ request: (id: string, { http }) => http.post<Member>('/api/members', { id }) }, injector);

      expect(add()).toBeUndefined();
      add.run('a');
      expect(add.pending()).toBe(true);
      expect(add.inputs()).toEqual(['a']);

      backend.expectOne('/api/members').flush({ id: 'a' });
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

    it('emits the value of each success in succeeded and the error of each failure in failed', async () => {
      const values: number[] = [];
      const errors: unknown[] = [];
      const double = actionSignal({
        request: (value: number) => (value < 0 ? Promise.reject(new Error('negative')) : Promise.resolve(value * 2)),
      }, injector);

      double.succeeded.subscribe(value => values.push(value));
      double.failed.subscribe(error => errors.push(error));
      double.run(2);
      await settle();
      double.run(-1);
      await settle();

      expect(values).toEqual([4]);
      expect(errors).toEqual([new Error('negative')]);
    });

    it('runs a fetcher request and fails on the tuple error it throws', async () => {
      const remove = actionSignal({
        request: async (id: string, { fetcher }) => {
          const [error] = await fetcher.delete<void>(`/api/members/${id}`);

          if (error) throw error;

          return null;
        },
      }, injector);

      remove.run('a');
      backend.expectOne('/api/members/a').flush(
        { message: ['id must be a UUID', 'member is the owner'] },
        { status: 400, statusText: 'Bad Request' },
      );
      await settle();

      expect(remove.error()).toBeInstanceOf(HttpErrorResponse);
      expect(remove.message()).toBe('id must be a UUID; member is the owner');

      remove.run('b');
      expect(remove.error()).toBeNull();
      backend.expectOne('/api/members/b').flush(null);
      await settle();

      expect(remove.result()).toEqual({ input: 'b', value: null });
    });

    it('runs several fetcher calls in a row, failing only on the errors it throws', async () => {
      const invite = actionSignal({
        request: async (email: string, { fetcher }) => {
          const [error, invitation] = await fetcher.post<Member>('/api/invitations', { email });

          if (error) throw error;
          // The invitation stands when the email fails
          await fetcher.post<void>(`/api/invitations/${invitation.id}/email`, null);

          return invitation;
        },
      }, injector);

      invite.run('a@example.com');
      backend.expectOne('/api/invitations').flush({ id: 'i1' });
      await settle();
      backend.expectOne('/api/invitations/i1/email').flush(null, { status: 502, statusText: 'Bad Gateway' });
      await settle();

      expect(invite()).toEqual({ id: 'i1' });
      expect(invite.error()).toBeNull();

      invite.run('b@example.com');
      backend.expectOne('/api/invitations').flush({ message: 'Already invited' }, { status: 409, statusText: 'Conflict' });
      await settle();

      expect(invite.message()).toBe('Already invited');
    });

    it('does not retry the fetcher calls', async () => {
      const save = actionSignal({
        request: async (_: void, { fetcher }) => {
          const [error] = await fetcher.post<void>('/api/save', null);

          if (error) throw error;
        },
      }, injector);

      save.run();
      backend.expectOne('/api/save').flush(null, { status: 0, statusText: 'Unknown Error' });
      await settle();

      backend.expectNone('/api/save');
      expect(save.error()).toBeInstanceOf(HttpErrorResponse);
    });
  });

  describe('strategies', () => {
    it('ignores runs while one is in flight by default', async () => {
      const save = actionSignal({ request: (name: string, { http }) => http.post('/api/save', { name }) }, injector);

      save.run('a');
      save.run('b');

      backend.expectOne('/api/save').flush({});
      await settle();

      expect(save.result()?.input).toBe('a');
    });

    it('queues runs with concat', async () => {
      const save = actionSignal({ strategy: 'concat', request: (name: string, { http }) => http.post(`/api/save/${name}`, null) }, injector);

      save.run('a');
      save.run('b');
      expect(save.inputs()).toEqual(['a']);

      backend.expectOne('/api/save/a').flush({});
      await settle();
      expect(save.inputs()).toEqual(['b']);

      backend.expectOne('/api/save/b').flush({});
      await settle();
      expect(save.pending()).toBe(false);
    });

    it('runs in parallel with merge and tracks every input', async () => {
      const remove = actionSignal({ strategy: 'merge', request: (id: string, { http }) => http.delete(`/api/members/${id}`) }, injector);

      remove.run('a');
      remove.run('b');
      expect(remove.inputs()).toEqual(['a', 'b']);

      backend.expectOne('/api/members/b').flush(null);
      await settle();
      expect(remove.inputs()).toEqual(['a']);

      backend.expectOne('/api/members/a').flush(null);
      await settle();
      expect(remove.inputs()).toEqual([]);
    });

    it('cancels the running request with switch', async () => {
      const search = actionSignal({ strategy: 'switch', request: (q: string, { http }) => http.post<string[]>('/api/search', { q }) }, injector);

      search.run('a');
      search.run('ab');
      expect(search.inputs()).toEqual(['ab']);

      const [first, second] = backend.match('/api/search');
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
    backend.expectOne('/api/members').flush([]);

    const add = actionSignal({ request: (id: string, { http }) => http.post('/api/members', { id }), reloads: [members] }, injector);

    add.run('a');
    backend.expectOne(request => request.method === 'POST').flush({});
    await settle();
    expect(add.pending()).toBe(true);

    backend.expectOne(request => request.method === 'GET').flush([{ id: 'a' }]);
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

  it('words its error by its own rules, the app\'s, and the fallback', async () => {
    const app = createEnvironmentInjector(
      [provideErrorMessages({ errors: httpErrors({ 403: 'Not allowed.', 404: 'Gone.' }), fallback: 'Something went wrong.' })],
      TestBed.inject(EnvironmentInjector),
    );
    const remove = actionSignal({
      request: (id: string, { http }) => http.delete(`/api/boards/${id}`),
      errors: httpErrors({ 404: 'This board was deleted', LOCKED: ({ body }) => `${body['by']} is editing this board` }),
    }, app);
    const failWith = async (status: number, body: object = {}) => {
      remove.run('a');
      backend.expectOne('/api/boards/a').flush({ message: 'server text', ...body }, { status, statusText: 'Refused' });
      await settle();

      return remove.message();
    };

    expect(remove.message()).toBeNull();
    expect(await failWith(404)).toBe('This board was deleted');
    expect(await failWith(409, { code: 'LOCKED', by: 'Ada' })).toBe('Ada is editing this board');
    expect(await failWith(403)).toBe('Not allowed.');
    expect(await failWith(500)).toBe('Something went wrong.');
  });

  it('words errors of other work, and any error with describe', async () => {
    const camera = actionSignal({
      request: () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
      errors: [errorOf(RangeError, 'Out of range.'), errorNamed({ NotAllowedError: 'Allow the camera first.' })],
    }, injector);

    camera.run();
    await settle();
    expect(camera.message()).toBe('Allow the camera first.');
    expect(camera.describe(new RangeError('x'))).toBe('Out of range.');
    expect(camera.describe(new Error('boom'))).toBe('boom');
  });

  it('still settles a succeeded run when a reload destroys its injector', async () => {
    const host = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const boards = fetcherSignal<string[]>({ url: '/api/boards', fallback: [] }, injector);
    await settle();
    backend.expectOne('/api/boards').flush(['a']);

    const remove = actionSignal({ request: (id: string, { http }) => http.delete(`/api/boards/${id}`), reloads: [boards] }, host);
    const succeeded: unknown[] = [];
    remove.succeeded.subscribe(value => succeeded.push(value));

    remove.run('a');
    backend.expectOne('/api/boards/a').flush(null);
    await settle();

    // The reload answers with a list that no longer shows the row holding the action
    host.destroy();
    backend.expectOne('/api/boards').flush([]);
    await settle();

    expect(succeeded).toEqual([null]);

    remove.run('b');
    backend.expectNone('/api/boards/b');
  });

  it('cancels the request in flight when its injector is destroyed', async () => {
    const child = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const save = actionSignal({ request: (name: string, { http }) => http.post('/api/save', { name }) }, child);

    save.run('a');

    const request = backend.expectOne('/api/save');
    child.destroy();

    expect(request.cancelled).toBe(true);
  });
});
