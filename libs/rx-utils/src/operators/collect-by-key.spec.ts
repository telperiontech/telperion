import { map } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { collectByKey } from './collect-by-key';

interface Person {
  id: string;
  name: string;
}

const ada: Person = { id: 'a', name: 'Ada' };
const alan: Person = { id: 'b', name: 'Alan' };
const adaRenamed: Person = { id: 'a', name: 'Ada L.' };
const grace: Person = { id: 'c', name: 'Grace' };

/** Map entries as plain arrays, so marbles compare them by value */
const entries = (collection: ReadonlyMap<string, Person>) => [...collection.values()].map(({ name }) => name);

describe('collectByKey', () => {
  let scheduler: TestScheduler;

  beforeEach(() => {
    scheduler = new TestScheduler((actual, expected) => expect(actual).toEqual(expected));
  });

  it('starts from the snapshot, then adds, replaces and removes', () => {
    scheduler.run(({ cold, hot, expectObservable }) => {
      const snapshots = cold('a', { a: [ada] });
      const upserts = hot('--b--r--', { b: alan, r: adaRenamed });
      const removals = hot('--------x', { x: 'b' });

      expectObservable(snapshots.pipe(collectByKey({ key: person => person.id, upserts, removals }), map(entries))).toBe('a-b--r--x', {
        a: ['Ada'],
        b: ['Ada', 'Alan'],
        r: ['Ada L.', 'Alan'],
        x: ['Ada L.'],
      });
    });
  });

  it('resets the collection on every snapshot', () => {
    scheduler.run(({ hot, expectObservable }) => {
      const snapshots = hot('a----s-', { a: [ada], s: [grace] });
      const upserts = hot('--b----', { b: alan });
      const removals = hot<string>('-------');

      expectObservable(snapshots.pipe(collectByKey({ key: person => person.id, upserts, removals }), map(entries))).toBe('a-b--s-', {
        a: ['Ada'],
        b: ['Ada', 'Alan'],
        s: ['Grace'],
      });
    });
  });

  it('emits a new map for every change and never changes an emitted one', () => {
    scheduler.run(({ cold, hot, expectObservable }) => {
      const emitted: ReadonlyMap<string, Person>[] = [];
      const snapshots = cold('a', { a: [ada] });
      const upserts = hot('--b', { b: alan });
      const removals = hot<string>('---');
      const result = snapshots.pipe(collectByKey({ key: person => person.id, upserts, removals }), map(collection => (emitted.push(collection), collection.size)));

      expectObservable(result).toBe('a-b', { a: 1, b: 2 });
      scheduler.flush();

      expect(emitted[0]).not.toBe(emitted[1]);
      expect(emitted[0]!.size).toBe(1);
    });
  });

  it('subscribes to the changes again for each snapshot', () => {
    scheduler.run(({ hot, expectObservable, expectSubscriptions }) => {
      const snapshots = hot('a--s--', { a: [ada], s: [alan] });
      const upserts = hot<Person>('------');
      const removals = hot<string>('------');

      expectObservable(snapshots.pipe(collectByKey({ key: person => person.id, upserts, removals }), map(entries))).toBe('a--s--', {
        a: ['Ada'],
        s: ['Alan'],
      });
      expectSubscriptions(upserts.subscriptions).toBe(['^--!', '---^']);
    });
  });
});
