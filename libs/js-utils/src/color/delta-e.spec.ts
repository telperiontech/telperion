import { deltaE } from './delta-e';

describe('deltaE', () => {
  it('is 0 for the same colour and 100 from black to white', () => {
    expect(deltaE('#257de0', '#257de0')).toBe(0);
    expect(deltaE('#000000', '#ffffff')).toBeCloseTo(100, 1);
  });

  it('does not depend on the order', () => {
    expect(deltaE('#257de0', '#d9581c', 'deutan')).toBeCloseTo(deltaE('#d9581c', '#257de0', 'deutan'), 10);
  });

  it('measures what a colour-blind reader sees', () => {
    const normal = deltaE('#d9302f', '#008a17');

    expect(normal).toBeGreaterThan(30);
    expect(deltaE('#d9302f', '#008a17', 'deutan')).toBeLessThan(normal / 2);
  });

  it('matches the reference chart-palette numbers', () => {
    expect(deltaE('#b07800', '#00866c')).toBeCloseTo(18.7, 1);
    expect(deltaE('#d28e05', '#00a888')).toBeCloseTo(21.1, 1);
  });
});
