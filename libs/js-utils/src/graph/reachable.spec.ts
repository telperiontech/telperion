import { reachable } from './reachable';

describe('reachable', () => {
  const links = new Map<string, string[]>([['a', ['b', 'c']], ['b', ['d']], ['c', ['d', 'a']], ['d', []], ['e', ['a']]]);
  const next = (node: string) => links.get(node) ?? [];

  it('reaches the nodes linked from the start, the start first and nearest next', () => {
    expect([...reachable(['a'], next)]).toEqual(['a', 'b', 'c', 'd']);
  });

  it('follows edges one way only', () => {
    expect([...reachable(['d'], next)]).toEqual(['d']);
    expect([...reachable(['e'], next)]).toEqual(['e', 'a', 'b', 'c', 'd']);
  });

  it('starts from several nodes at once, each once', () => {
    expect([...reachable(['b', 'b', 'e'], next)]).toEqual(['b', 'e', 'd', 'a', 'c']);
  });

  it('reaches nothing from nothing', () => {
    expect(reachable([], next).size).toBe(0);
  });

  it('visits each node once, also in cycles', () => {
    const visits = new Map<number, number>();
    const ring = (node: number) => {
      visits.set(node, (visits.get(node) ?? 0) + 1);

      return [(node + 1) % 100, (node + 99) % 100];
    };

    expect(reachable([0], ring).size).toBe(100);
    expect([...visits.values()].every(count => count === 1)).toBe(true);
  });

  it('walks a long chain without running out of stack', () => {
    expect(reachable([0], node => (node < 100_000 ? [node + 1] : [])).size).toBe(100_001);
  });
});
