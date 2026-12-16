import { describe, expect, it } from 'vitest';
import { paintletModuleSource } from './module-source';
import { PaintletClass } from './types';

class TestPaintlet {
  static get inputProperties(): string[] {
    return ['--tp-test-color'];
  }

  paint(): void {
    // noop
  }
}

describe('paintletModuleSource', () => {
  it('registers the serialized class under the given name', () => {
    expect(paintletModuleSource('tp-test', TestPaintlet)).toMatch(/^registerPaint\("tp-test", class TestPaintlet \{/);
  });

  it('is a module without imports that evaluates on its own', () => {
    const registrations: [string, PaintletClass][] = [];
    const source = paintletModuleSource('tp-test', TestPaintlet);

    new Function('registerPaint', source)((name: string, worklet: PaintletClass) => registrations.push([name, worklet]));

    expect(source).not.toMatch(/\bimport\b/);
    expect(registrations).toHaveLength(1);
    expect(registrations[0][0]).toBe('tp-test');
    expect(registrations[0][1].inputProperties).toEqual(['--tp-test-color']);
  });

  it('quotes the name as a string literal', () => {
    expect(paintletModuleSource('a"b', TestPaintlet).startsWith('registerPaint("a\\"b", ')).toBe(true);
  });
});
