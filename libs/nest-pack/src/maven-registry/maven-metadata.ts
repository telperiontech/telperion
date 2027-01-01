import type { MavenVersion } from './maven-package-store';
import type { MavenPath } from './maven-path';
import { MavenRegistryError } from './maven-registry-error';
import { MavenXml } from './maven-xml';

/**
 * The `maven-metadata.xml` of a package. The registry writes it from the versions that are published, and never keeps
 * the one a client uploads: of that it only reads which versions the client takes for published, so that two publishes
 * at the same time can't lose each other's.
 *
 * Internal to this entry point: not exported.
 */
export class MavenMetadata {
  /**
   * @param path The package
   * @param versions Its versions, the first published first (at least one)
   * @returns The document; `latest` and `release` are the version published last
   */
  static render({ group, artifact }: MavenPath, versions: readonly MavenVersion[]): string {
    const { version: latest = '', publishedAt = new Date(0) } = versions.at(-1) ?? {};
    const element = (name: string, text: string) => `<${name}>${MavenXml.escape(text)}</${name}>`;

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<metadata>',
      `  ${element('groupId', group)}`,
      `  ${element('artifactId', artifact)}`,
      '  <versioning>',
      `    ${element('latest', latest)}`,
      `    ${element('release', latest)}`,
      '    <versions>',
      ...versions.map(({ version }) => `      ${element('version', version)}`),
      '    </versions>',
      `    ${element('lastUpdated', publishedAt.toISOString().replace(/\D/g, '').slice(0, 14))}`,
      '  </versioning>',
      '</metadata>',
      '',
    ].join('\n');
  }

  /**
   * @param path The package in the URL
   * @param content The document a client uploads at the end of a publish
   * @returns The versions it lists
   * @throws {MavenRegistryError} **400** for a document that is not the metadata of the package
   */
  static versionsOf({ group, artifact }: MavenPath, content: Uint8Array): readonly string[] {
    const metadata = MavenXml.parse(content, 'maven-metadata.xml');
    const versions = (metadata.find('versioning', 'versions')?.all('version') ?? []).map(({ text }) => text);

    if (metadata.find('groupId')?.text !== group || metadata.find('artifactId')?.text !== artifact || !versions.length) {
      throw MavenRegistryError.badRequest(`maven-metadata.xml does not list versions of ${group}:${artifact}`);
    }

    return [...new Set(versions)];
  }
}
