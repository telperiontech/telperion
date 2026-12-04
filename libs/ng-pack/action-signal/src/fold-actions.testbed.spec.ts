import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { actionSignal } from './action-signal';
import { onFailure, onRun, onSettled, onSuccess } from './action-reducers';
import { isActionSuccess } from './action-result';
import { foldActions, on, onChange } from './fold-actions';

interface IssuedSecret {
  id: string;
  plain: string;
}

interface Project {
  id: string;
  name: string;
}

/** Lets promises settle. */
const settle = () => new Promise(resolve => setTimeout(resolve));
/** A request that fails for the inputs in `failing` and resolves with `value(input)` for the others. */
const resolving = <Input, Result>(value: (input: Input) => Result, failing: readonly Input[] = []) =>
  (input: Input): Promise<Result> => (failing.includes(input) ? Promise.reject(new Error('failed')) : Promise.resolve(value(input)));

describe('foldActions', () => {
  let injector: Injector;

  beforeEach(() => {
    injector = TestBed.inject(Injector);
  });

  it('starts at the initial value and folds the updates in order', () => {
    const numbers = new Subject<number>();
    const doubles = new Subject<void>();
    const total = foldActions(1, [on(numbers, (sum: number, n) => sum + n), on(doubles, (sum: number) => sum * 2)], injector);

    expect(total()).toBe(1);
    numbers.next(2);
    doubles.next();
    numbers.next(1);
    expect(total()).toBe(7);
  });

  it('runs inside an injection context without an injector', () => {
    const held = TestBed.runInInjectionContext(() => foldActions<string | null>(null, []));

    expect(held()).toBeNull();
  });

  describe('onSuccess', () => {
    it('gets the input of a void action and leaves the state on a failure', async () => {
      const revoke = actionSignal({ request: resolving((_id: string) => undefined, ['locked']) }, injector);
      const ids = foldActions<readonly string[]>(['a', 'b', 'locked'], [
        onSuccess(revoke, (held, _void, id) => held.filter(other => other !== id)),
      ], injector);

      revoke.run('a');
      await settle();
      expect(ids()).toEqual(['b', 'locked']);

      revoke.run('locked');
      await settle();
      expect(ids()).toEqual(['b', 'locked']);
      expect(revoke.error()).toEqual(new Error('failed'));
    });

    it('follows several actions', async () => {
      const issue = actionSignal({ request: resolving((_: void) => ({ id: 'issued' })) }, injector);
      const rotate = actionSignal({ request: resolving((id: string) => ({ id: `${id}-rotated` })) }, injector);
      const token = foldActions<{ id: string } | null>(null, [onSuccess([issue, rotate], (_held, issued) => issued)], injector);

      issue.run();
      await settle();
      expect(token()).toEqual({ id: 'issued' });

      rotate.run('issued');
      await settle();
      expect(token()).toEqual({ id: 'issued-rotated' });
    });
  });

  describe('onFailure', () => {
    it('runs only on a failure, with the error and the input', async () => {
      const save = actionSignal({ request: resolving((name: string) => name, ['taken']) }, injector);
      const failures = foldActions<readonly string[]>([], [
        onFailure(save, (held, error, name) => [...held, `${name}: ${(error as Error).message}`]),
      ], injector);

      save.run('free');
      await settle();
      expect(failures()).toEqual([]);

      save.run('taken');
      await settle();
      expect(failures()).toEqual(['taken: failed']);
    });
  });

  describe('onSettled', () => {
    it('runs on every outcome', async () => {
      const save = actionSignal({ request: resolving((name: string) => name.length, ['bad']) }, injector);
      const outcomes = foldActions<readonly string[]>([], [
        onSettled(save, (held, result) => [...held, isActionSuccess(result) ? `${result.input}=${result.value}` : `${result.input}!`]),
      ], injector);

      save.run('good');
      await settle();
      save.run('bad');
      await settle();
      expect(outcomes()).toEqual(['good=4', 'bad!']);
    });
  });

  describe('onRun', () => {
    it('runs as a run starts, before its request completes', async () => {
      const response = new Subject<void>();
      const rename = actionSignal({ request: (_: Project) => response }, injector);
      const project = foldActions<Project>({ id: 'p', name: 'Old' }, [onRun(rename, (_held, renamed) => renamed)], injector);

      rename.run({ id: 'p', name: 'New' });
      expect(rename.pending()).toBe(true);
      expect(project()).toEqual({ id: 'p', name: 'New' });

      response.next();
      response.complete();
      await settle();
      expect(rename.pending()).toBe(false);
    });

    it('skips a run that the exhaust strategy ignores', () => {
      const response = new Subject<void>();
      const save = actionSignal({ request: (_: string) => response }, injector);
      const started = foldActions<readonly string[]>([], [onRun(save, (held, name) => [...held, name])], injector);

      save.run('first');
      save.run('second');
      expect(started()).toEqual(['first']);
    });
  });

  describe('onChange', () => {
    it('runs when the signal changes, not for the value it starts with', () => {
      const projectId = signal('a');
      const secret = foldActions<IssuedSecret | null>({ id: 's', plain: 'shown once' }, [onChange(projectId, () => null, injector)], injector);

      TestBed.tick();
      expect(secret()).toEqual({ id: 's', plain: 'shown once' });

      projectId.set('b');
      TestBed.tick();
      expect(secret()).toBeNull();
    });
  });

  describe('scenarios', () => {
    it('keeps a secret shown once until it is revoked', async () => {
      const createSecret = actionSignal({ request: resolving((name: string) => ({ id: `${name}-id`, plain: `${name}-plain` })) }, injector);
      const revokeSecret = actionSignal({ request: resolving((_id: string) => undefined, ['locked-id']) }, injector);
      const issuedSecret = foldActions<IssuedSecret | null>(null, [
        onSuccess(createSecret, (_held, secret) => secret),
        onSuccess(revokeSecret, (held, _void, secretId) => (held?.id === secretId ? null : held)),
      ], injector);

      createSecret.run('relay');
      await settle();
      expect(issuedSecret()).toEqual({ id: 'relay-id', plain: 'relay-plain' });

      // Revoking another secret keeps the one shown
      revokeSecret.run('other-id');
      await settle();
      expect(issuedSecret()).toEqual({ id: 'relay-id', plain: 'relay-plain' });

      revokeSecret.run('relay-id');
      await settle();
      expect(issuedSecret()).toBeNull();
    });

    it('updates a held record when it is renamed', async () => {
      const createToken = actionSignal({ request: resolving((name: string): Project => ({ id: `${name}-id`, name })) }, injector);
      const renameToken = actionSignal({ request: resolving((body: Project) => body) }, injector);
      const issuedToken = foldActions<Project | null>(null, [
        onSuccess(createToken, (_held, token) => token),
        onSuccess(renameToken, (held, renamed) => (held?.id === renamed.id ? renamed : held)),
      ], injector);

      createToken.run('ci');
      await settle();
      renameToken.run({ id: 'someone-else', name: 'other' });
      await settle();
      expect(issuedToken()).toEqual({ id: 'ci-id', name: 'ci' });

      renameToken.run({ id: 'ci-id', name: 'deploys' });
      await settle();
      expect(issuedToken()).toEqual({ id: 'ci-id', name: 'deploys' });
    });

    it('drops the held value when every secret is revoked', async () => {
      const createSecret = actionSignal({ request: resolving((name: string) => ({ id: `${name}-id`, plain: `${name}-plain` })) }, injector);
      const revokeAll = actionSignal({ request: resolving((_: void) => undefined) }, injector);
      const issuedSecret = foldActions<IssuedSecret | null>(null, [
        onSuccess(createSecret, (_held, secret) => secret),
        onSuccess(revokeAll, () => null),
      ], injector);

      createSecret.run('relay');
      await settle();
      expect(issuedSecret()).not.toBeNull();

      revokeAll.run();
      await settle();
      expect(issuedSecret()).toBeNull();
    });
  });
});
