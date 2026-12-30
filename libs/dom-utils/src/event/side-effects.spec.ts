import { globSync, readFileSync } from 'node:fs';
import { matchesGlob, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const { sideEffects } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { sideEffects: string[] };

/** An event module is imported for its side effect only: a bundler drops one that `sideEffects` does not name. */
describe('sideEffects of the package', () => {
  it.each(globSync('src/event/*-events.ts', { cwd: root }).map(file => file.replaceAll('\\', '/')))('keeps %s, as source and as built', file => {
    const built = ['ts', 'js', 'cjs'].map(extension => file.replace(/ts$/, extension));

    expect(built.filter(path => !sideEffects.some(glob => matchesGlob(path, glob)))).toEqual([]);
  });
});
