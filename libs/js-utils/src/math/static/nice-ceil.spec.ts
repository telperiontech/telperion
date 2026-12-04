import './nice-ceil';

describe('NiceCeil Static Function', () => {
  it('should round up to the next nice value', () => {
    expect(Math.niceCeil(3)).toBe(5);
    expect(Math.niceCeil(101)).toBe(200);
    expect(Math.niceCeil(0.03)).toBe(0.05);
  });

  it('should use the given steps', () => {
    expect(Math.niceCeil(30, [1, 2.5, 5])).toBe(50);
  });
});
