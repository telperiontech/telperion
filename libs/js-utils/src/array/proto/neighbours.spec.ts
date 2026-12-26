import './neighbours';

import { neighbours } from '../neighbours';

describe('Array.prototype.neighbours', () => {
  it.each(['a', 'b', 'c', 'missing', undefined])('should look around %j like the function', item => {
    const array = ['a', 'b', 'c'];

    expect(array.neighbours(item)).toEqual(neighbours(array, item));
  });
});
