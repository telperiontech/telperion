import { SparklineScene } from './sparkline-scene';

describe('SparklineScene', () => {
  it('draws a line and its last point, without axes', () => {
    const scene = SparklineScene.build([12, 14, 13, 18, 21], { width: 80, height: 16 }, 'line');

    expect(scene.marks.map(({ type }) => type)).toEqual(['line', 'dot']);
    expect(scene.ticks).toEqual([]);
  });

  it('draws columns from zero', () => {
    const scene = SparklineScene.build([1, 2, null, 4], { width: 80, height: 16 }, 'columns');

    expect(scene.marks.filter(({ type }) => type === 'bar')).toHaveLength(3);
  });

  it('copes with no values', () => {
    expect(SparklineScene.build([], { width: 80, height: 16 }, 'line').marks.map(({ type }) => type)).toEqual(['line']);
  });
});
