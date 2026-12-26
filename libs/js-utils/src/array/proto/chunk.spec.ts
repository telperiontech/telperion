import './chunk';

import { chunk } from '../chunk';

describe('Array.prototype.chunk', () => {
  it('should split like the function', () => {
    const array = [1, 2, 3, 4, 5];

    expect(array.chunk(2)).toEqual(chunk(array, 2));
    expect(() => array.chunk(0)).toThrow(RangeError);
  });
});
