import { ChartModels } from '../model/chart-model';
import { BandScene } from './band-scene';
import { type BarMark, MarkRules } from './scene';

const categories = ['a', 'b', 'c'].map(key => ({ key, label: key, longLabel: key }));
const model = (values: (number | null)[][], stacked = false) =>
  ChartModels.from({ categories, series: values.map((series, index) => ({ key: `s${index}`, name: `S${index}`, values: series })), stacked, locale: 'en' });
const bars = (scene: ReturnType<typeof BandScene.build>) => scene.marks.filter((mark): mark is BarMark => mark.type === 'bar');

describe('BandScene', () => {
  it('starts the value axis at zero and ends it on a round number', () => {
    const scene = BandScene.build(model([[3, 7, 9]]), { width: 300, height: 100 }, 'vertical');

    expect(scene.ticks[0]?.value).toBe(0);
    expect(scene.ticks.map(({ value }) => value)).toContain(10);
    expect(scene.baseline).toBe(100);
  });

  it('keeps ticks whole when every value is whole, and allows halves otherwise', () => {
    const ticks = (values: number[]) =>
      BandScene.build(model([values]), { width: 300, height: 100 }, 'vertical').ticks.map(({ value }) => value);

    expect(ticks([0, 2, 1])).toEqual([0, 1, 2]);
    expect(ticks([0, 0, 0])).toEqual([0, 1]);
    expect(ticks([0, 1.5, 1])).toEqual([0, 0.5, 1, 1.5]);
  });

  it('draws grid lines only at whole ticks for whole values', () => {
    expect(BandScene.build(model([[0, 2, 1]]), { width: 300, height: 100 }, 'vertical').grid).toHaveLength(2);
  });

  it('keeps bars at most 24px wide with a 2px gap between neighbours', () => {
    const scene = BandScene.build(model([[1, 2, 3], [2, 3, 4]]), { width: 900, height: 100 }, 'vertical');
    const [first, second] = bars(scene);

    expect(first?.width).toBe(MarkRules.MAX_BAR);
    expect((second?.x ?? 0) - ((first?.x ?? 0) + (first?.width ?? 0))).toBeCloseTo(MarkRules.GAP);
  });

  it('rounds the data end: the top above zero, the bottom below it', () => {
    const scene = BandScene.build(model([[5, -5, 2]]), { width: 300, height: 100 }, 'vertical');

    expect(bars(scene).map(({ end }) => end)).toEqual(['top', 'bottom', 'top']);
  });

  it('draws no bar for a gap', () => {
    expect(bars(BandScene.build(model([[1, null, 3]]), { width: 300, height: 100 }, 'vertical'))).toHaveLength(2);
  });

  it('rounds only the outer segment of a stack, with a gap between segments', () => {
    const scene = BandScene.build(model([[2, 2, 2], [3, 3, 3]], true), { width: 300, height: 100 }, 'vertical');
    const [lower, upper] = bars(scene).filter(({ category }) => category === 'a');

    expect([lower?.end, upper?.end]).toEqual(['none', 'top']);
    expect((lower?.y ?? 0) - ((upper?.y ?? 0) + (upper?.height ?? 0))).toBeCloseTo(MarkRules.GAP);
  });

  it('lays bars out horizontally, the data end on the right', () => {
    const scene = BandScene.build(model([[4, 6, 8]]), { width: 300, height: 120 }, 'horizontal');
    const [bar] = bars(scene);

    expect(scene.orientation).toBe('horizontal');
    expect(bar?.x).toBe(0);
    expect(bar?.end).toBe('right');
    expect(scene.zero.x1).toBe(0);
  });

  it('has a legend only for two or more series', () => {
    expect(BandScene.build(model([[1, 2, 3]]), { width: 300, height: 100 }, 'vertical').legend).toEqual([]);
    expect(BandScene.build(model([[1, 2, 3], [1, 2, 3]]), { width: 300, height: 100 }, 'vertical').legend).toHaveLength(2);
  });

  it('thins category labels that would collide', () => {
    const many = ChartModels.from({ categories: Array.from({ length: 30 }, (_, index) => ({ key: `${index}`, label: `${index}`, longLabel: `${index}` })), series: [] });
    const scene = BandScene.build(many, { width: 300, height: 100 }, 'vertical');

    expect(scene.categories.filter(({ labelled }) => labelled).length).toBeLessThan(30);
    expect(scene.categories[0]?.labelled).toBe(true);
  });
});
