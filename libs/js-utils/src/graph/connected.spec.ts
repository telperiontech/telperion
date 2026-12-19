import { connected } from './connected';

describe('connected', () => {
  const beside = (key: string) => {
    const [x, y] = key.split(',').map(Number);

    return [`${x - 1},${y}`, `${x + 1},${y}`, `${x},${y - 1}`, `${x},${y + 1}`];
  };

  it('tells one piece from several', () => {
    expect(connected(['0,0', '1,0', '1,1'], beside)).toBe(true);
    expect(connected(['0,0', '1,0', '3,0'], beside)).toBe(false);
    expect(connected(['0,0', '1,1'], beside)).toBe(false);
  });

  it('ignores neighbours outside the nodes', () => {
    expect(connected(['5,5'], beside)).toBe(true);
  });

  it('calls no nodes and one node connected', () => {
    expect(connected([], beside)).toBe(true);
    expect(connected(['0,0'], beside)).toBe(true);
  });

  it('counts each node once', () => {
    expect(connected(['0,0', '0,0', '0,1'], beside)).toBe(true);
  });
});
