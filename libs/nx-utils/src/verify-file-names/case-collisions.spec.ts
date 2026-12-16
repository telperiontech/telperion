import { caseCollisions } from './case-collisions';

describe('caseCollisions', () => {
  it('groups a file and a folder whose names differ only in case', () => {
    expect(caseCollisions(['LICENSE', 'README.md', 'license', 'license/index.js', 'license\\index.cjs'])).toEqual([
      ['LICENSE', 'license'],
    ]);
  });

  it('finds collisions at any depth, once per spelling', () => {
    expect(caseCollisions(['a/Foo.js', 'a/foo.js', 'a/foo.js', 'b/foo.js'])).toEqual([['a/Foo.js', 'a/foo.js']]);
  });

  it('is empty when every path is spelled one way', () => {
    expect(caseCollisions(['LICENSE.md', 'license/index.js', 'index.js'])).toEqual([]);
  });
});
