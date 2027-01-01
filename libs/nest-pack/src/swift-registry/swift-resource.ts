import { Readable } from 'node:stream';

import { ContentMeter } from '../internal/registry/content-digests';
import type { RegistryFile } from '../internal/registry/registry-download';
import type { StreamedArtifactStorage } from './artifact-storage';
import type { SwiftManifest, SwiftVersion } from './swift-package-store';
import type { SwiftPath } from './swift-path';
import { SwiftToolsVersion } from './swift-tools-version';

/**
 * What the registry answers a path with: a document it writes, a manifest or a source archive.
 *
 * Internal to this entry point: not exported.
 */
export class SwiftResource implements RegistryFile {
  private constructor(
    readonly size: number,
    readonly type: string,
    readonly etag: string,
    readonly modified: Date,
    readonly headers: Readonly<Record<string, string>>,
    readonly open: RegistryFile['open'],
  ) {}

  /**
   * @param versions The versions of a package, the first published first
   * @param baseUrl The registry's base URL
   * @returns The list of the package's releases, or `undefined` for a package without any
   */
  static releases(versions: readonly SwiftVersion[], baseUrl: string): SwiftResource | undefined {
    const latest = versions.at(-1);
    const releases = versions.map(({ name, version }) => [version, { url: `${baseUrl}${name.replace('.', '/')}/${version}` }] as const);

    return latest && SwiftResource.#text(JSON.stringify({ releases: Object.fromEntries(releases) }), 'application/json', latest.publishedAt);
  }

  /**
   * @param version A version
   * @returns What is known about it, with the checksum and the signature of its source archive
   */
  static release({ name, version, sha256, signature, metadata, publishedAt }: SwiftVersion): SwiftResource {
    const signing = signature ? { signing: { signatureBase64Encoded: signature.base64, signatureFormat: signature.format } } : {};
    const release = {
      id: name,
      version,
      resources: [{ name: 'source-archive', type: 'application/zip', checksum: sha256, ...signing }],
      metadata,
      publishedAt: publishedAt.toISOString(),
    };

    return SwiftResource.#text(JSON.stringify(release), 'application/json', publishedAt);
  }

  /**
   * @param version A version
   * @param file One of its manifests
   * @param url The URL of its `Package.swift`
   * @returns The manifest; `Package.swift` with links to those of tools versions
   */
  static manifest({ manifests, publishedAt }: SwiftVersion, file: SwiftManifest, url: string): SwiftResource {
    const alternates = manifests
      .map(manifest => ({ ...manifest, tools: SwiftToolsVersion.ofFile(manifest.file) }))
      .filter(({ tools }) => tools !== undefined)
      .map(({ file: filename, tools, toolsVersion }) => `<${url}?swift-version=${tools}>; rel="alternate"; filename="${filename}"; swift-tools-version="${toolsVersion}"`);

    return SwiftResource.#text(file.content, 'text/x-swift', publishedAt, {
      'Content-Disposition': `attachment; filename="${file.file}"`,
      ...(alternates.length && !SwiftToolsVersion.ofFile(file.file) ? { Link: alternates.join(', ') } : {}),
    });
  }

  /**
   * @param version A version
   * @param path Its path
   * @param artifacts Where its source archive is
   * @returns The source archive
   */
  static archive({ storageKey, size, sha256, signature, publishedAt }: SwiftVersion, path: SwiftPath, artifacts: StreamedArtifactStorage): SwiftResource {
    const headers = {
      'Content-Disposition': `attachment; filename="${path.artifact}-${path.version}.zip"`,
      Digest: `sha-256=${Buffer.from(sha256, 'hex').toString('base64')}`,
      ...(signature ? { 'X-Swift-Package-Signature-Format': signature.format, 'X-Swift-Package-Signature': signature.base64 } : {}),
    };

    return new SwiftResource(size, 'application/zip', sha256, publishedAt, headers, range =>
      range ? artifacts.createRangeReadStream(storageKey, range) : artifacts.createReadStream(storageKey),
    );
  }

  static #text(text: string, type: string, modified: Date, headers: Readonly<Record<string, string>> = {}): SwiftResource {
    const content = Buffer.from(text);

    return new SwiftResource(content.length, type, ContentMeter.digestsOf(content).sha256, modified, headers, ({ start, end } = { start: 0, end: content.length }) =>
      Readable.from([content.subarray(start, end + 1)]),
    );
  }
}
