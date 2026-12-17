// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import { loadScript, ScriptLoadError } from './load-script';

describe('loadScript', () => {
  const scripts = () => [...document.head.querySelectorAll('script')];

  afterEach(() => scripts().forEach(script => script.remove()));

  it('adds an async script with its attributes and resolves on load', async () => {
    const load = loadScript('https://cdn.example.com/a.js', { attributes: { nonce: 'n1', crossorigin: 'anonymous' } });
    const [script] = scripts();

    expect(script.src).toBe('https://cdn.example.com/a.js');
    expect(script.async).toBe(true);
    expect(script.getAttribute('nonce')).toBe('n1');
    expect(script.getAttribute('crossorigin')).toBe('anonymous');

    script.dispatchEvent(new Event('load'));
    await expect(load).resolves.toBe(script);
  });

  it('loads an address once per document', () => {
    const first = loadScript('https://cdn.example.com/b.js');
    const second = loadScript('https://cdn.example.com/b.js');

    expect(second).toBe(first);
    expect(scripts()).toHaveLength(1);
  });

  it('loads into another document on its own', () => {
    const other = document.implementation.createHTMLDocument();

    loadScript('https://cdn.example.com/c.js');
    loadScript('https://cdn.example.com/c.js', { document: other });

    expect(scripts()).toHaveLength(1);
    expect(other.head.querySelectorAll('script')).toHaveLength(1);
  });

  it('rejects with a ScriptLoadError when the script fails', async () => {
    const load = loadScript('https://cdn.example.com/blocked.js');

    scripts()[0].dispatchEvent(new Event('error'));
    await expect(load).rejects.toEqual(new ScriptLoadError('https://cdn.example.com/blocked.js'));
    await expect(load).rejects.toHaveProperty('src', 'https://cdn.example.com/blocked.js');
  });
});
