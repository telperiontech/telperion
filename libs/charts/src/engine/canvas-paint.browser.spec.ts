import { describe, expect, it } from 'vitest';

import { ChartModels } from '../model/chart-model';
import { BandScene } from '../scene/band-scene';
import { CanvasPaint, type Context2D } from './canvas-paint';

describe.runIf(globalThis.OffscreenCanvas)('CanvasPaint', () => {
  it('paints the same bars the SVG engine draws, at the device pixel ratio', () => {
    const model = ChartModels.from({ categories: [{ key: 'a', label: 'a', longLabel: 'a' }], series: [{ key: 's', name: 'S', values: [10] }] });
    const scene = BandScene.build(model, { width: 100, height: 100 }, 'vertical');
    const canvas = new OffscreenCanvas(1, 1);
    const context = canvas.getContext('2d') as Context2D;

    CanvasPaint.paint(context, scene, { series: { s: 'rgb(255, 0, 0)' }, grid: 'rgb(0, 0, 0)', zero: 'rgb(0, 0, 0)', surface: 'rgb(255, 255, 255)' }, 2);

    expect([canvas.width, canvas.height]).toEqual([200, 200]);
    // The middle of the only bar, in device pixels
    expect([...context.getImageData(100, 150, 1, 1).data]).toEqual([255, 0, 0, 255]);
    // Beside it, nothing
    expect(context.getImageData(10, 150, 1, 1).data[3]).toBe(0);
  });
});
