import { createHash } from 'node:crypto';

import { chunk } from '@telperion/js-utils/array/chunk';
import { concurrencyLimit } from '@telperion/js-utils/promise';
import { hours } from '@telperion/js-utils/time/hours';
import { minutes } from '@telperion/js-utils/time/minutes';

import { ExpiringCache } from '../internal/expiring-cache';
import { type ImageSource, ImageSourceError, type SourceManifest } from './image-source';

/**
 * Something a released tag leads to
 */
export interface ReleasedItem {
  /** What it is; the blobs of an attestation (e.g. a provenance) are not an image's, so its config is a `blob` */
  kind: 'image' | 'attestation' | 'config' | 'blob';

  /** The released tag it was found under */
  tag: string;

  /** The digest of the manifest that names it; its own for a tag's manifest */
  manifest: string;

  /** When this knowledge ends, so that a tag withdrawn at the source is noticed */
  until: number;
}

/**
 * A manifest of a released image
 */
export interface ReleasedManifest extends SourceManifest {
  digest: string;
}

/** The parts of a manifest or index that name other content */
interface ManifestLinks {
  manifests?: readonly Descriptor[];
  config?: Descriptor;
  layers?: readonly Descriptor[];
}

interface Descriptor {
  digest: string;
  annotations?: Record<string, string>;
}

/**
 * One image's released content: its released tags, and every manifest and blob they lead to. Nothing else is found,
 * so a digest is no way around the released tags.
 *
 * What a tag leads to is learnt from the manifests as clients read them. A digest nobody led to yet (a reference
 * pinned by digest, a restart, another replica) is looked for in the released tags, newest first.
 *
 * Internal to this entry point: not exported.
 */
export class ReleasedContent {
  static readonly #TAG = /^\w[\w.-]{0,127}$/;
  static readonly #DIGEST = /^sha256:[a-f0-9]{64}$/;
  /** The formats the search understands */
  static readonly #ACCEPT = [
    'application/vnd.oci.image.index.v1+json',
    'application/vnd.oci.image.manifest.v1+json',
    'application/vnd.docker.distribution.manifest.list.v2+json',
    'application/vnd.docker.distribution.manifest.v2+json',
  ].join(', ');
  /** How long a tag's content is known before the source is asked again */
  static readonly #KNOWN_FOR = hours(1);
  /** How long the list of tags is known: a digest that isn't released asks for it at most this often */
  static readonly #TAGS_KNOWN_FOR = minutes(1);
  /** Tags searched at the same time */
  static readonly #SEARCHED_AT_ONCE = 5;

  readonly #items = new Map<string, ReleasedItem>();
  /** The tags whose content is completely known, until when */
  readonly #searched = new Map<string, number>();
  readonly #tags: ExpiringCache<readonly string[]>;
  /** One search at a time: the layers of a pull arrive together, and the first search answers for all of them */
  readonly #searches = concurrencyLimit(1);

  /**
   * @param source Where the image is kept
   * @param repository Its repository there
   * @param isReleased Whether a tag is a released version
   * @param now The clock
   */
  constructor(
    private readonly source: ImageSource,
    private readonly repository: string,
    private readonly isReleased: (tag: string) => Promise<boolean>,
    private readonly now: () => number = Date.now,
  ) {
    this.#tags = new ExpiringCache(now);
  }

  /**
   * @param reference A tag or a digest
   * @param accept The formats the client understands
   * @returns The manifest, or `undefined` when there is none or it is not released
   */
  async manifest(reference: string, accept = ReleasedContent.#ACCEPT): Promise<ReleasedManifest | undefined> {
    const origin = await (ReleasedContent.#DIGEST.test(reference) ? this.find(reference) : this.#release(reference));

    return origin && this.#read(reference, accept, origin);
  }

  /**
   * @param digest The digest of a manifest or blob
   * @returns What it is, or `undefined` when no released tag leads to it
   */
  async find(digest: string): Promise<ReleasedItem | undefined> {
    return ReleasedContent.#DIGEST.test(digest) ? (this.#known(digest) ?? this.#searches(async () => this.#known(digest) ?? this.#search(digest))) : undefined;
  }

  #known(digest: string): ReleasedItem | undefined {
    const item = this.#items.get(digest);

    return item && item.until > this.now() ? item : undefined;
  }

  /** The origin of a released tag's manifest */
  async #release(tag: string): Promise<ReleasedItem | undefined> {
    return ReleasedContent.#TAG.test(tag) && (await this.isReleased(tag)) ? { kind: 'image', tag, manifest: '', until: this.now() + ReleasedContent.#KNOWN_FOR } : undefined;
  }

  /** Reads a manifest the origin leads to, and remembers what it leads to itself */
  async #read(reference: string, accept: string, origin: ReleasedItem): Promise<ReleasedManifest | undefined> {
    const manifest = await this.source.manifest({ repository: this.repository, reference, accept });

    if (!manifest) {
      return undefined;
    }

    const digest = `sha256:${createHash('sha256').update(manifest.content).digest('hex')}`;

    if (ReleasedContent.#DIGEST.test(reference) && reference !== digest) {
      throw new ImageSourceError(502, `The source answered ${reference} with other content`);
    }

    this.#remember(digest, { ...origin, manifest: digest });
    ReleasedContent.#linksOf(manifest, digest, origin).forEach(([linked, item]) => this.#remember(linked, item));

    return { ...manifest, digest };
  }

  /** What a manifest names, known as long as the manifest itself */
  static #linksOf(manifest: SourceManifest, digest: string, origin: ReleasedItem): [string, ReleasedItem][] {
    const { manifests = [], config, layers = [] } = ReleasedContent.#parse(manifest.content);
    const as = (kind: ReleasedItem['kind']) => ({ digest: linked }: Descriptor): [string, ReleasedItem] => [linked, { ...origin, kind, manifest: digest }];
    const isAttestation = ({ annotations }: Descriptor) => annotations?.['vnd.docker.reference.type'] === 'attestation-manifest';

    return [
      ...layers.map(as('blob')),
      ...[config ?? []].flat().map(as(origin.kind === 'attestation' ? 'blob' : 'config')),
      ...manifests.map(linked => as(isAttestation(linked) ? 'attestation' : 'image')(linked)),
    ];
  }

  static #parse(content: Uint8Array): ManifestLinks {
    try {
      return JSON.parse(new TextDecoder().decode(content)) as ManifestLinks;
    } catch {
      throw new ImageSourceError(502, 'The source answered with a manifest that is not JSON');
    }
  }

  /** The newest tag names an item; what an older reading knew for longer stays known as long */
  #remember(digest: string, item: ReleasedItem): void {
    this.#items.set(digest, { ...item, until: Math.max(item.until, this.#items.get(digest)?.until ?? 0) });
  }

  /** Looks for a digest in the released tags that are not completely known, newest first, until it turns up */
  async #search(digest: string): Promise<ReleasedItem | undefined> {
    this.#forgetExpired();

    const tags = (await this.#releasedTags()).filter(tag => !this.#searched.has(tag));

    for (const batch of chunk(tags, ReleasedContent.#SEARCHED_AT_ONCE)) {
      await Promise.all(batch.map(tag => this.#learn(tag)));

      if (this.#known(digest)) {
        break;
      }
    }

    return this.#known(digest);
  }

  #forgetExpired(): void {
    [...this.#items].filter(([, { until }]) => until <= this.now()).forEach(([digest]) => this.#items.delete(digest));
    [...this.#searched].filter(([, until]) => until <= this.now()).forEach(([tag]) => this.#searched.delete(tag));
  }

  /** The released tags, newest version first */
  #releasedTags(): Promise<readonly string[]> {
    return this.#tags.get('', async () => {
      const tags = await this.source.tags(this.repository);
      const released = await Promise.all(tags.map(tag => this.isReleased(tag)));
      const value = tags.filter((_, index) => released[index]).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));

      return { value, ttl: ReleasedContent.#TAGS_KNOWN_FOR };
    });
  }

  /** Reads all manifests of a tag */
  async #learn(tag: string): Promise<void> {
    const origin = await this.#release(tag);

    if (origin) {
      await this.#readAll(tag, origin);
      this.#searched.set(tag, origin.until);
    }
  }

  async #readAll(reference: string, origin: ReleasedItem): Promise<void> {
    const manifest = await this.#read(reference, ReleasedContent.#ACCEPT, origin);
    const manifests = manifest ? ReleasedContent.#linksOf(manifest, manifest.digest, origin).filter(([, { kind }]) => kind === 'image' || kind === 'attestation') : [];

    await Promise.all(manifests.map(([digest, item]) => this.#readAll(digest, item)));
  }
}
