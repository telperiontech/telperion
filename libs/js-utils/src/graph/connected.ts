import { reachable } from '@telperion/js-utils/graph/reachable';

/**
 * #### Connected
 *
 * Whether every node of `nodes` can be reached from every other by steps to `neighbours` within `nodes`: one
 * piece, not several. Neighbours outside `nodes` are ignored, so `neighbours` may name places that hold
 * nothing (e.g. every cell next to a grid cell). No nodes, or one, are connected.
 *
 * Takes linear time in the nodes and their edges. `neighbours` should be symmetric (an undirected graph):
 * with one-way edges this tells whether everything is reachable from the first node.
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { connected } from "@telperion/js-utils/graph";
 *
 * const cells = ["0,0", "1,0", "3,0"];
 * const beside = (key: string) => {
 *   const [x, y] = key.split(",").map(Number);
 *   return [`${x - 1},${y}`, `${x + 1},${y}`, `${x},${y - 1}`, `${x},${y + 1}`];
 * };
 *
 * connected(cells, beside); // false: "3,0" is apart
 * connected(cells.slice(0, 2), beside); // true
 * ```
 * * * *
 * @param nodes The nodes of the graph
 * @param neighbours The nodes one step from a node
 * @returns Whether the nodes form one piece
 */
export function connected<N>(nodes: Iterable<N>, neighbours: (node: N) => Iterable<N>): boolean {
  const all = new Set(nodes);
  const inside = (node: N) => [...neighbours(node)].filter(next => all.has(next));

  return reachable([...all].slice(0, 1), inside).size === all.size;
}
