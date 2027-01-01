import { MavenRegistryError } from './maven-registry-error';
import { MavenXml } from './maven-xml';

const parse = (source: string | Uint8Array) => MavenXml.parse(typeof source === 'string' ? Buffer.from(source) : source, 'sdk-1.0.pom');

describe('MavenXml', () => {
  it('reads elements, text, CDATA, comments and references', () => {
    const root = parse(
      `\ufeff<?xml version='1.0' encoding="utf-8" standalone="yes"?>\n<!-- a <b> -->\n<project xmlns:x="http://x/" x:y='>'>\n<name> A &amp; B &#x41;&#66; </name ><empty/><list><item>1</item><item><![CDATA[<2>]]></item></list></project>\n`,
    );

    expect(root.name).toBe('project');
    expect(root.find('name')?.text).toBe('A & B AB');
    expect(root.find('empty')?.text).toBe('');
    expect(root.find('list')?.all('item').map(({ text }) => text)).toEqual(['1', '<2>']);
    expect(root.find('list', 'missing', 'item')).toBeUndefined();
  });

  it('writes text that it reads again', () => {
    const text = `<a> & "b" 'c'`;

    expect(parse(`<x>${MavenXml.escape(text)}</x>`).text).toBe(text);
  });

  it.each([
    ['an entity of its own', '<?xml version="1.0"?><!DOCTYPE p [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><p>&b;</p>', 'has a document type'],
    ['an external entity', '<!DOCTYPE p [<!ENTITY a SYSTEM "file:///etc/passwd">]><p>&a;</p>', 'has a document type'],
    ['a document type in lower case', '<!doctype p><p/>', 'has a document type'],
    ['an unknown entity', '<p>&nbsp;</p>', 'unknown entity'],
    ['the name of an object property as entity', '<p>&constructor;</p>', 'unknown entity'],
    ['a lone ampersand', '<p>a & b</p>', 'unknown entity'],
    ['a character out of range', '<p>&#x110000;</p>', 'unknown entity'],
    ['an element that is not closed', '<p><a></p>', 'not well-formed'],
    ['no root', '<!-- -->', 'not well-formed'],
    ['two roots', '<p/><p/>', 'not well-formed'],
    ['an end without a start', '</p>', 'not well-formed'],
    ['text outside', '<p/>x', 'not well-formed'],
    ['an open comment', '<p/><!-- ', 'not well-formed'],
    ['a document type behind an open tag', '<p><!DOCTYPE p></p>', 'has a document type'],
    ['nothing', '', 'not well-formed'],
    ['another encoding it names', '<?xml version="1.0" encoding="UTF-7"?><p/>', 'not in UTF-8'],
    ['a control character', '<p>\u0001</p>', 'not in UTF-8'],
  ])('refuses %s', (_name, source, message) => {
    expect(() => parse(source)).toThrow(MavenRegistryError);
    expect(() => parse(source)).toThrow(message);
  });

  it('refuses a document in UTF-16, where a document type would not be seen', () => {
    expect(() => parse(Buffer.from('\ufeff<!DOCTYPE p><p/>', 'utf16le'))).toThrow('not in UTF-8');
    expect(() => parse(Buffer.from('<!DOCTYPE p><p/>', 'utf16le'))).toThrow('not in UTF-8');
  });

  it.each([
    ['deep', `${'<a>'.repeat(300_000)}`],
    ['with many attributes', `<a${' b="c"'.repeat(300_000)}`],
    ['with much white space', `<a${' '.repeat(2_000_000)}`],
    ['with open comments', '<!-- '.repeat(400_000)],
    ['with long comments', `<a><!--${'-'.repeat(2_000_000)}`],
    ['with many references', `<a>${'&#'.repeat(1_000_000)}</a>`],
  ])('refuses a large document %s quickly', (_name, source) => {
    const started = performance.now();

    expect(() => parse(source)).toThrow(MavenRegistryError);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
