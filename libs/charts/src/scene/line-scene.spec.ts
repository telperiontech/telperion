import { ChartModels } from '../model/chart-model';
import { LineScene } from './line-scene';

const categories = ['a', 'b', 'c', 'd'].map(key => ({ key, label: key, longLabel: key }));
const model = ChartModels.from({ categories, series: [{ key: 'mrr', name: 'MRR', values: [1, null, 3, 4] }] });

describe('LineScene', () => {
  it('draws a line through the band centres, broken at a gap', () => {
    const scene = LineScene.build(model, { width: 400, height: 100 }, false);
    const line = scene.marks.find(mark => mark.type === 'line');

    expect(line?.type === 'line' && line.points[0]).toBe(scene.categories[0]?.center);
    expect(line?.type === 'line' && Number.isNaN(line.points[3])).toBe(true);
  });

  it('keeps ticks whole for counts', () => {
    const counts = ChartModels.from({ categories, series: [{ key: 'started', name: 'Started', values: [0, 2, 1, 0] }] });

    expect(LineScene.build(counts, { width: 400, height: 100 }, false).ticks.map(({ value }) => value)).toEqual([0, 1, 2]);
  });

  it('marks the last point', () => {
    const dots = LineScene.build(model, { width: 400, height: 100 }, false).marks.filter(mark => mark.type === 'dot');

    expect(dots).toHaveLength(1);
    expect(dots[0]?.type === 'dot' && dots[0].category).toBe('d');
  });

  it('adds a fill down to the zero line for an area, under the line', () => {
    const scene = LineScene.build(model, { width: 400, height: 100 }, true);

    expect(scene.marks.map(({ type }) => type)).toEqual(['area', 'line', 'dot']);
    expect(scene.marks[0]?.type === 'area' && scene.marks[0].base).toBe(scene.baseline);
  });
});
