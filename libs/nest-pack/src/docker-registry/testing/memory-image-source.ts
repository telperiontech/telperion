import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';

import type { ImageSource, SourceBlob, SourceBlobRequest, SourceManifest, SourceManifestRequest } from '../image-source';

/**
 * The digests of an image a {@link MemoryImageSource} keeps
 */
export interface MemoryImage {
  /** The digest its tag points to: the index of the platforms */
  index: string;

  /** The digest of each platform's manifest, e.g. `linux/amd64` */
  platforms: Readonly<Record<string, string>>;

  /** The digest of each platform's config */
  configs: Readonly<Record<string, string>>;

  /** The digests of the layers, shared by the platforms */
  layers: readonly string[];
}

/**
 * #### Memory Image Source
 *
 * An {@link ImageSource} in memory, for tests and local development. `add()` makes an image of a few texts as layers.
 * The images are complete for the protocol, but nothing in them runs.
 *
 * * * *
 * Example:
 * ```typescript
 * const source = new MemoryImageSource();
 * source.add('acme-corp/server', '1.2.3', { layers: ['a layer'] });
 *
 * const TestRegistry = createDockerRegistry({ ...options, source: () => source });
 * ```
 */
export class MemoryImageSource implements ImageSource {
  /** The manifests and blobs of each repository, by digest */
  readonly #content = new Map<string, SourceManifest>();
  readonly #tags = new Map<string, Map<string, string>>();

  /**
   * @param options `linkTo` answers blobs with a link to `<linkTo>/<digest>` instead of their content, as GitHub does
   */
  constructor(private readonly options: { linkTo?: string } = {}) {}

  /**
   * Adds an image under a tag; a tag that exists moves to it
   *
   * @param repository The repository
   * @param tag The tag
   * @param image Its platforms (default `linux/amd64`) and layers
   * @returns The digests of its parts
   */
  add(repository: string, tag: string, { platforms = ['linux/amd64'], layers = [`${repository}:${tag}`] }: { platforms?: readonly string[]; layers?: readonly string[] } = {}): MemoryImage {
    const stored = layers.map(layer => this.#store(repository, layer, 'application/vnd.oci.image.layer.v1.tar'));
    const images = platforms.map(platform => {
      const [os, architecture] = platform.split('/');
      const config = this.#store(repository, JSON.stringify({ os, architecture, version: tag }), 'application/vnd.oci.image.config.v1+json');
      const manifest = this.#storeManifest(repository, 'application/vnd.oci.image.manifest.v1+json', { config, layers: stored });

      return { platform, config, manifest: { ...manifest, platform: { os, architecture } } };
    });
    const index = this.#storeManifest(repository, 'application/vnd.oci.image.index.v1+json', { manifests: images.map(({ manifest }) => manifest) });

    this.#tags.set(repository, new Map(this.#tags.get(repository)).set(tag, index.digest));

    return {
      index: index.digest,
      platforms: Object.fromEntries(images.map(({ platform, manifest }) => [platform, manifest.digest])),
      configs: Object.fromEntries(images.map(({ platform, config }) => [platform, config.digest])),
      layers: stored.map(({ digest }) => digest),
    };
  }

  manifest({ repository, reference }: SourceManifestRequest): Promise<SourceManifest | undefined> {
    return Promise.resolve(this.#content.get(`${repository}@${this.#tags.get(repository)?.get(reference) ?? reference}`));
  }

  blob({ repository, digest }: SourceBlobRequest): Promise<SourceBlob | undefined> {
    const { linkTo } = this.options;
    const content = this.#content.get(`${repository}@${digest}`)?.content;

    return Promise.resolve(
      content && (linkTo ? { kind: 'redirect', location: `${linkTo}/${digest}` } : { kind: 'content', size: content.length, body: Readable.from([Buffer.from(content)]) }),
    );
  }

  tags(repository: string): Promise<readonly string[]> {
    return Promise.resolve([...(this.#tags.get(repository)?.keys() ?? [])]);
  }

  #storeManifest(repository: string, mediaType: string, body: Record<string, unknown>) {
    return this.#store(repository, JSON.stringify({ schemaVersion: 2, mediaType, ...body }), mediaType);
  }

  /** Stores content and describes it as the manifests do */
  #store(repository: string, text: string, mediaType: string): { mediaType: string; digest: string; size: number } {
    const content = Buffer.from(text);
    const digest = `sha256:${createHash('sha256').update(content).digest('hex')}`;

    this.#content.set(`${repository}@${digest}`, { content, mediaType });

    return { mediaType, digest, size: content.length };
  }
}
