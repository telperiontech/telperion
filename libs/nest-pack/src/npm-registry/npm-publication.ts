import { createHash } from 'node:crypto';

import type { NpmVersion } from './npm-package-store';
import { NpmNames } from './npm-names';
import { NpmRegistryError } from './npm-registry-error';

/**
 * The parts of the body `npm publish` sends that are read here
 */
interface PublishBody {
  _id?: unknown;
  name?: unknown;
  'dist-tags'?: unknown;
  versions?: unknown;
  _attachments?: unknown;
}

/**
 * One version as `npm publish` sends it, checked: the version to record, its tarball and the dist-tags to point at it.
 *
 * Internal to this entry point: not exported.
 */
export class NpmPublication {
  /**
   * @param version The version to record
   * @param tarball Its tarball
   * @param tags The dist-tags that point at it (`latest` when the body names none)
   */
  private constructor(
    readonly version: NpmVersion,
    readonly tarball: Buffer,
    readonly tags: readonly string[],
  ) {}

  /**
   * Reads and checks the body of `npm publish`: exactly one version of the package in the URL, with a semver version,
   * exactly one tarball that matches its length, `dist.shasum` and `dist.integrity`, and dist-tags that point at it
   *
   * @param name The package in the URL
   * @param body The parsed JSON body
   * @param publishedAt When it is published
   * @returns The publication
   * @throws {NpmRegistryError} **400** for a body the registry does not accept
   */
  static parse(name: string, body: unknown, publishedAt: Date): NpmPublication {
    const publish = NpmPublication.#record(body, 'Expected a JSON object') as PublishBody;

    NpmPublication.#require(publish.name === name && (publish._id === undefined || publish._id === name), `Package name does not match the URL (${name})`);

    const versions = Object.entries(NpmPublication.#optionalRecord(publish.versions));
    NpmPublication.#require(versions.length === 1, 'Exactly one version must be published per request');

    const [[version, manifestBody]] = versions as [[string, unknown]];
    NpmPublication.#require(NpmNames.isVersion(version), `'${version}' is not a valid semver version`);

    const manifest = NpmPublication.#record(manifestBody, 'The version manifest does not match the package name and version');
    NpmPublication.#require(manifest['name'] === name && manifest['version'] === version, 'The version manifest does not match the package name and version');

    const attachments = Object.values(NpmPublication.#optionalRecord(publish._attachments));
    NpmPublication.#require(attachments.length === 1, 'Exactly one tarball must be attached');

    const attachment = NpmPublication.#optionalRecord(attachments[0]);
    NpmPublication.#require(typeof attachment['data'] === 'string' && attachment['data'] !== '', 'The attachment has no data');

    const tarball = Buffer.from(attachment['data'] as string, 'base64');
    NpmPublication.#require(typeof attachment['length'] !== 'number' || attachment['length'] === tarball.length, 'The attachment length does not match its data');

    const shasum = createHash('sha1').update(tarball).digest('hex');
    const integrity = `sha512-${createHash('sha512').update(tarball).digest('base64')}`;
    const { dist, ...stored } = manifest;
    const expected = NpmPublication.#optionalRecord(dist);
    NpmPublication.#require(typeof expected['shasum'] !== 'string' || expected['shasum'] === shasum, 'Tarball does not match dist.shasum');
    NpmPublication.#require(typeof expected['integrity'] !== 'string' || NpmPublication.#matchesIntegrity(expected['integrity'], integrity), 'Tarball does not match dist.integrity');

    const distTags = Object.entries(NpmPublication.#optionalRecord(publish['dist-tags']));
    distTags.forEach(([tag, tagged]) => {
      NpmPublication.#require(NpmNames.isDistTag(tag), `'${tag}' is not a valid dist-tag`);
      NpmPublication.#require(tagged === version, `dist-tag '${tag}' must point at ${version}`);
    });

    return new NpmPublication(
      { name, version, manifest: stored, shasum, integrity, size: tarball.length, storageKey: `npm/${name}/${NpmNames.tarball(name, version)}`, publishedAt },
      tarball,
      distTags.length ? distTags.map(([tag]) => tag) : ['latest'],
    );
  }

  /** A plain object (not an array, not `null`) */
  static #isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  /** The value as an object, or **400** `message` */
  static #record(value: unknown, message: string): Record<string, unknown> {
    NpmPublication.#require(NpmPublication.#isRecord(value), message);

    return value as Record<string, unknown>;
  }

  /** The value as an object, or an empty one */
  static #optionalRecord(value: unknown): Record<string, unknown> {
    return NpmPublication.#isRecord(value) ? value : {};
  }

  /** **400** `message` unless the condition holds */
  static #require(condition: boolean, message: string): void {
    if (!condition) {
      throw NpmRegistryError.badRequest(message);
    }
  }

  /** `expected` may list several hashes separated by spaces; a sha512 one, if any, must match */
  static #matchesIntegrity(expected: string, actual: string): boolean {
    const sha512 = expected.split(/\s+/).filter(entry => entry.startsWith('sha512-'));

    return sha512.length === 0 || sha512.some(entry => entry.split('?')[0] === actual);
  }
}
