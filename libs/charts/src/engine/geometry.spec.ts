import { MarkGeometry } from './geometry';

describe('MarkGeometry', () => {
  it('rounds only the data end of a bar', () => {
    const top = MarkGeometry.svg(MarkGeometry.bar, { type: 'bar', series: 's', category: 'c', x: 0, y: 0, width: 20, height: 50, end: 'top' });
    const none = MarkGeometry.svg(MarkGeometry.bar, { type: 'bar', series: 's', category: 'c', x: 0, y: 0, width: 20, height: 50, end: 'none' });

    expect(top.match(/A4,4/g)).toHaveLength(2);
    expect(none).not.toMatch(/A[1-9]/);
  });

  it('breaks a line at a gap', () => {
    const path = MarkGeometry.svg(MarkGeometry.line, { type: 'line', series: 's', points: [0, 0, 10, Number.NaN, 20, 5, 30, 6] });

    expect(path.match(/M/g)).toHaveLength(2);
  });
});
