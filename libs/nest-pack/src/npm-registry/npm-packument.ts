import type { NpmVersion } from './npm-package-store';
import { NpmNames } from './npm-names';

/**
 * A package document ("packument") as npm reads it: every version with its `dist`, the dist-tags and the publish times.
 *
 * Internal to this entry point: not exported.
 */
export class NpmPackument {
  /**
   * @param body The document
   */
  private constructor(readonly body: Readonly<Record<string, unknown>>) {}

  /**
   * @param name The package
   * @param versions Its versions, the first published first (at least one)
   * @param tags Its dist-tags
   * @param baseUrl The registry's base URL, ending with `/`
   * @returns The document
   */
  static of(name: string, versions: readonly NpmVersion[], tags: Readonly<Record<string, string>>, baseUrl: string): NpmPackument {
    const published = versions.map(({ publishedAt }) => publishedAt.toISOString());

    return new NpmPackument({
      _id: name,
      name,
      'dist-tags': tags,
      versions: Object.fromEntries(
        versions.map(({ version, manifest, shasum, integrity }) => [
          version,
          { ...manifest, _id: `${name}@${version}`, name, version, dist: { tarball: NpmPackument.tarballUrl(baseUrl, name, version), shasum, integrity } },
        ]),
      ),
      time: {
        created: published[0],
        modified: published[published.length - 1],
        ...Object.fromEntries(versions.map(({ version }, index) => [version, published[index]])),
      },
    });
  }

  /**
   * @param baseUrl The registry's base URL, ending with `/`
   * @param name The package
   * @param version The version
   * @returns The URL npm downloads the version's tarball from
   */
  static tarballUrl(baseUrl: string, name: string, version: string): string {
    return `${baseUrl}${name}/-/${NpmNames.tarball(name, version)}`;
  }
}
