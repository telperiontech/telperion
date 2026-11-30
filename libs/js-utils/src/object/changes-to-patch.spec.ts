import { changedProperties } from './changed-properties';
import { changesToPatch } from './changes-to-patch';

describe('changesToPatch', () => {
  it('should return the next values', () => {
    expect(changesToPatch({ title: ['Draft', 'Final'], tags: [[], ['docs']], dueAt: ['2026-12-01', null] })).toEqual({
      title: 'Final',
      tags: ['docs'],
      dueAt: null,
    });
  });

  it('should return an empty patch for no changes', () => {
    expect(changesToPatch({})).toEqual({});
  });

  it('should skip properties without a change', () => {
    expect(changesToPatch({ title: ['Draft', 'Final'], done: undefined })).toEqual({ title: 'Final' });
  });

  it('should turn changedProperties back into a typed patch', () => {
    const current = { title: 'Draft', done: false };
    const patch = changesToPatch(changedProperties(current, { title: 'Final', done: false }, ['title', 'done']));
    const title: string | undefined = patch.title;

    expect(title).toBe('Final');
    expect(patch).toEqual({ title: 'Final' });
  });
});
