import { changedProperties } from './changed-properties';

interface Task {
  title: string;
  tags: string[];
  meta: { color: string } | null;
  done: boolean;
  dueAt: string | null;
}

const task: Task = { title: 'Write docs', tags: ['docs'], meta: { color: 'red' }, done: false, dueAt: null };
const keys = ['title', 'tags', 'meta', 'done', 'dueAt'] as const;

/**
 * A partial update, typed like a request body would be
 */
function update(patch: Partial<Task>): Partial<Task> {
  return patch;
}

describe('changedProperties', () => {
  it('should return the changed properties as [previous, next] pairs', () => {
    expect(changedProperties(task, update({ title: 'Ship docs', done: true }), keys)).toEqual({
      title: ['Write docs', 'Ship docs'],
      done: [false, true],
    });
  });

  it('should treat undefined in the patch as keep', () => {
    expect(changedProperties(task, update({ title: undefined, done: undefined }), keys)).toEqual({});
  });

  it('should report null as a change', () => {
    expect(changedProperties(task, update({ meta: null }), keys)).toEqual({ meta: [{ color: 'red' }, null] });
    expect(changedProperties(task, update({ dueAt: '2026-12-01' }), keys)).toEqual({ dueAt: [null, '2026-12-01'] });
  });

  it('should skip values equal to the current ones', () => {
    expect(changedProperties(task, update({ title: 'Write docs', done: false, dueAt: null }), keys)).toEqual({});
  });

  it('should compare arrays and objects by content', () => {
    expect(changedProperties(task, update({ tags: ['docs'], meta: { color: 'red' } }), keys)).toEqual({});
    expect(changedProperties(task, update({ tags: ['docs', 'urgent'], meta: { color: 'blue' } }), keys)).toEqual({
      tags: [['docs'], ['docs', 'urgent']],
      meta: [{ color: 'red' }, { color: 'blue' }],
    });
  });

  it('should keep the order of arrays significant', () => {
    expect(changedProperties({ tags: ['a', 'b'] }, { tags: ['b', 'a'] }, ['tags'])).toEqual({ tags: [['a', 'b'], ['b', 'a']] });
  });

  it('should check only the given keys', () => {
    expect(changedProperties(task, { title: 'Ship docs', done: true, extra: 1 }, ['done'])).toEqual({ done: [false, true] });
  });

  it('should accept only keys of both the current values and the patch', () => {
    // @ts-expect-error `extra` is not a key of the current values
    changedProperties(task, { extra: 1 }, ['extra']);
    // @ts-expect-error `done` is not a key of the patch
    changedProperties(task, { title: 'x' }, ['done']);
  });

  it('should type the pairs from the current values and the patch', () => {
    const changes = changedProperties(task, { title: 'Ship docs' as string | undefined }, ['title']);
    const title: [string, string] | undefined = changes.title;

    expect(title).toEqual(['Write docs', 'Ship docs']);
  });

  it('should read with generic keys without a cast, and keep concrete keys optional', () => {
    /** Code that does not know the keys, e.g. an audit log helper */
    function details<T extends object, P extends object, K extends keyof T & keyof P & string>(current: T, patch: P, changed: readonly K[]) {
      return Object.fromEntries(Object.entries(changedProperties(current, patch, changed)).map(([key, [from, to]]) => [key, { from, to }]));
    }

    expect(details(task, update({ done: true }), keys)).toEqual({ done: { from: false, to: true } });

    const changes = changedProperties(task, update({ title: 'Ship docs' }), keys);
    // @ts-expect-error a property that did not change is missing
    const title: string = changes.title[1];

    expect(title).toBe('Ship docs');
  });
});
