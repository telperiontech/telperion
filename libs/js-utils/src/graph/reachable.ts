/**
 * #### Reachable
 *
 * The nodes reachable from `start` by following `neighbours`, `start` included: a breadth-first walk, in the
 * order it reaches them (`start` first, then the nodes one step away, then two, …). Each node is visited
 * once, so the walk takes linear time in the nodes and edges it reaches, and cycles end it.
 *
 * Nodes compare by `SameValueZero`, as in a `Set`: use primitives (ids, `"x,y"` keys) or the same object
 * instances that `neighbours` returns.
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { reachable } from "@telperion/js-utils/graph";
 *
 * const links = new Map([["a", ["b"]], ["b", ["c"]], ["c", ["a"]], ["d", []]]);
 *
 * reachable(["a"], node => links.get(node) ?? []); // Set { "a", "b", "c" }
 * ```
 * * * *
 * @param start The nodes the walk starts from
 * @param neighbours The nodes one step from a node
 * @returns The reached nodes, in the order they were reached
 */
export function reachable<N>(start: Iterable<N>, neighbours: (node: N) => Iterable<N>): ReadonlySet<N> {
  const reached = new Set(start);
  // One pass over a queue that grows as the walk reaches nodes (an array iterator sees what is pushed during
  // the pass). A recursion per step would be shorter, but it overflows the stack on a chain of ~10,000 steps.
  const queue = [...reached];

  for (const node of queue) {
    queue.push(...[...neighbours(node)].filter(next => !reached.has(next) && reached.add(next)));
  }

  return reached;
}
