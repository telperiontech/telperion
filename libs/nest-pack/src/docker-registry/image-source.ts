import type { Readable } from 'node:stream';

/**
 * A manifest (or an index of manifests) as the source keeps it
 */
export interface SourceManifest {
  /** Its exact bytes: its digest is computed from them */
  content: Uint8Array;

  /** Its media type, e.g. `application/vnd.oci.image.index.v1+json` */
  mediaType: string;
}

/**
 * Which manifest a registry asks its source for
 */
export interface SourceManifestRequest {
  /** The repository at the source, e.g. `acme-corp/server` */
  repository: string;

  /** A tag, or a digest such as `sha256:…` */
  reference: string;

  /** The `Accept` header of the client: the manifest formats it understands */
  accept: string;
}

/**
 * Which blob (a layer or an image's config) a registry asks its source for
 */
export interface SourceBlobRequest {
  /** The repository at the source, e.g. `acme-corp/server` */
  repository: string;

  /** The blob's digest, `sha256:…` */
  digest: string;

  /** `HEAD` when the client only asks whether the blob exists: `body` is then not read, and may be empty */
  method: 'GET' | 'HEAD';

  /** Aborts when the client is gone, so the source can stop */
  signal: AbortSignal;
}

/**
 * Where a blob is: behind a (signed, short-lived) link the client follows on its own, so it never passes through the
 * service, or its content, which the registry streams (`size` in bytes, when the source knows it)
 */
export type SourceBlob =
  | { kind: 'redirect'; location: string }
  | { kind: 'content'; size?: number; body: Readable };

/**
 * Where the images behind a `createDockerRegistry` registry are kept, read only. `GhcrImageSource` reads GitHub's
 * container registry; `MemoryImageSource` of `@telperion/nest-pack/docker-registry/testing` keeps images in memory.
 *
 * What does not exist is `undefined`. A source that can't tell throws an {@link ImageSourceError}, so that a failure
 * is never answered as "not found".
 */
export interface ImageSource {
  /**
   * @param request The repository and the tag or digest
   * @returns The manifest, or `undefined` when there is none
   */
  manifest(request: SourceManifestRequest): Promise<SourceManifest | undefined>;

  /**
   * @param request The repository and the digest
   * @returns The blob, or `undefined` when there is none
   */
  blob(request: SourceBlobRequest): Promise<SourceBlob | undefined>;

  /**
   * @param repository The repository at the source
   * @returns All its tags, in any order
   */
  tags(repository: string): Promise<readonly string[]>;
}

/**
 * Why an {@link ImageSource} could not answer. The registry passes the status on to the client with a message of its
 * own; this message is only logged. It must not contain a token or a signed link.
 */
export class ImageSourceError extends Error {
  /**
   * @param status **429** when the source limits requests, **503** when it is not available now (e.g. a timeout),
   * **502** for anything else (unreachable, refuses the product's token, answers nonsense)
   * @param message What went wrong, for the log
   * @param retryAfter The source's `Retry-After` in seconds, passed on to the client
   */
  constructor(
    readonly status: 429 | 502 | 503,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ImageSourceError';
  }
}
