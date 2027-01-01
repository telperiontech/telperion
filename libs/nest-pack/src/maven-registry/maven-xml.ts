import { escapeHtml } from '@telperion/js-utils/string/escape-html';

import { MavenRegistryError } from './maven-registry-error';

/** An element under construction */
interface XmlNode {
  name: string;
  text: string;
  children: XmlNode[];
}

/**
 * An element of a POM or a `maven-metadata.xml`, read by a parser that knows no document types and so no entities
 * but the five of XML itself: nothing can be expanded or loaded, here or later by a client that parses the same file.
 * Attributes are checked for their form and left out.
 *
 * Internal to this entry point: not exported.
 */
export class MavenXml {
  /** A comment, a processing instruction, a CDATA section, an end tag, a start tag or text */
  static readonly #TOKEN =
    /<!--[^]*?-->|<\?[^]*?\?>|<!\[CDATA\[(?<data>[^]*?)\]\]>|<\/(?<end>[^\s<>/]+)\s*>|<(?<start>[^\s<>/!?][^\s<>/]*)(?:\s+[^\s<>/=]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*\s*(?<empty>\/?)>|(?<text>[^<]+)/gy;

  static readonly #REFERENCE = /&(?:#(?<decimal>\d{1,7})|#x(?<hex>[\da-fA-F]{1,6})|(?<name>\w+));|&/g;

  static readonly #ENTITIES: ReadonlyMap<string, string> = new Map(Object.entries({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }));

  /** What no XML document holds; a NUL tells of another encoding */
   
  static readonly #CONTROL = /[\0-\x08\x0b\x0c\x0e-\x1f]/;

  /**
   * @param node The element
   */
  private constructor(private readonly node: XmlNode) {}

  /** The element's name */
  get name(): string {
    return this.node.name;
  }

  /** Its text, without the white space around it */
  get text(): string {
    return this.node.text.trim();
  }

  /**
   * @param content A document in UTF-8
   * @param label What it is, for the message
   * @returns Its root element
   * @throws {MavenRegistryError} **400** for a document that is not well-formed, in another encoding, or with a document type
   */
  static parse(content: Uint8Array, label: string): MavenXml {
    const document: XmlNode = { name: '', text: '', children: [] };
    const open = [document];
    const source = MavenXml.#decode(content, label);
    const end = [...source.matchAll(MavenXml.#TOKEN)].reduce((_end, { 0: token, index, groups = {} }) => {
      const parent = open.at(-1) ?? MavenXml.#refuse(label, 'is not well-formed XML');

      parent.text += groups['data'] ?? MavenXml.#unescape(groups['text'] ?? '', label);

      if (groups['start']) {
        const node: XmlNode = { name: groups['start'], text: '', children: [] };
        parent.children.push(node);
        open.push(...(groups['empty'] ? [] : [node]));
      }

      if (groups['end'] && (open.length < 2 || open.pop()?.name !== groups['end'])) {
        MavenXml.#refuse(label, 'is not well-formed XML');
      }

      return index + token.length;
    }, 0);
    const [root, ...others] = document.children;

    return end === source.length && root && !others.length && open.length === 1 && !document.text.trim()
      ? new MavenXml(root)
      : MavenXml.#refuse(label, /^<!DOCTYPE/i.test(source.slice(end)) ? 'has a document type, which is not accepted' : 'is not well-formed XML');
  }

  /**
   * @param text Any text
   * @returns The text for an element's content
   */
  static escape(text: string): string {
    return escapeHtml(text);
  }

  static #refuse(label: string, problem: string): never {
    throw MavenRegistryError.badRequest(`${label} ${problem}`);
  }

  /** The document's text: only UTF-8, so that everybody who parses it reads the same */
  static #decode(content: Uint8Array, label: string): string {
    try {
      const source = new TextDecoder('utf-8', { fatal: true }).decode(content);
      const encoding = /^<\?xml[^>]*?\sencoding\s*=\s*["']([^"']*)["']/.exec(source)?.[1] ?? 'utf-8';

      return !MavenXml.#CONTROL.test(source) && encoding.toLowerCase() === 'utf-8' ? source : MavenXml.#refuse(label, 'is not in UTF-8');
    } catch {
      return MavenXml.#refuse(label, 'is not in UTF-8');
    }
  }

  static #unescape(text: string, label: string): string {
    return text.replace(MavenXml.#REFERENCE, (...match) => {
      const { decimal, hex, name = '' } = match.at(-1) as Record<string, string | undefined>;
      const code = decimal ? parseInt(decimal, 10) : parseInt(hex ?? '', 16);

      return (code <= 0x10ffff ? String.fromCodePoint(code) : MavenXml.#ENTITIES.get(name)) ?? MavenXml.#refuse(label, 'has an unknown entity');
    });
  }

  /**
   * @param name The name of the elements in this one
   * @returns All of them
   */
  all(name: string): readonly MavenXml[] {
    return this.node.children.filter(child => child.name === name).map(child => new MavenXml(child));
  }

  /**
   * @param path The names of elements, each in the one before
   * @returns The first such element, if any
   */
  find(...path: readonly string[]): MavenXml | undefined {
    return path.reduce<MavenXml | undefined>((element, name) => element?.all(name)[0], this);
  }
}
