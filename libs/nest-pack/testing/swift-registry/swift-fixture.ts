import { createHash } from 'node:crypto';

import { Controller, Get, type INestApplication, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import type { StreamedArtifactStorage } from '../../src/swift-registry/artifact-storage';
import { createSwiftRegistry } from '../../src/swift-registry/create-swift-registry';
import type { SwiftRegistryOptions } from '../../src/swift-registry/swift-registry-options';
import { MemoryArtifactStorage, MemorySwiftPackageStore } from '../../src/swift-registry/testing';
import { type Answer, type CallOptions, RegistryClient } from '../registry/registry-client';
import { type ZipFile, zipOf } from './zip-fixture';

/** A customer, as the product knows them */
export interface Customer {
  id: string;
  packages: readonly string[];
}

/** A part of a publish */
export interface Part {
  name: string;
  content: string | Buffer;
  /** Its header lines, in the place of the usual ones */
  headers?: readonly string[];
}

export const PUBLISH_TOKEN = 'p'.repeat(32);
export const MANIFEST = '// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: "sdk")\n';

/** The customers' tokens, their downloads and the registry's storage */
@Injectable()
export class Customers {
  readonly downloads: unknown[] = [];
  store = new MemorySwiftPackageStore();
  artifacts: StreamedArtifactStorage = new MemoryArtifactStorage();
  failDownloads = false;
  private readonly tokens: Record<string, Customer> = {
    'token-a': { id: 'a', packages: ['acme.sdk'] },
    'token-b': { id: 'b', packages: ['acme.other'] },
  };

  /** The keys of the stored archives */
  get keys(): string[] {
    return [...(this.artifacts as MemoryArtifactStorage).files.keys()];
  }

  find(token: string): Customer | undefined {
    return this.tokens[token];
  }

  record(download: unknown): void {
    if (this.failDownloads) {
      throw new Error('database down');
    }
    this.downloads.push(download);
  }
}

@Controller('api')
class ApiController {
  @Get()
  api() {
    return { api: true };
  }
}

/** A service with a Swift registry on `swift.example.com`, and a client of it */
export class SwiftFixture {
  static readonly BOUNDARY = 'b-1';
  readonly #client: RegistryClient;

  private constructor(
    readonly app: INestApplication,
    readonly customers: Customers,
    readonly port: number,
  ) {
    this.#client = new RegistryClient(port, 'swift.example.com');
  }

  static async start(options: Partial<SwiftRegistryOptions<Customer, readonly [typeof Customers]>> = {}, customers = new Customers(), port = 0): Promise<SwiftFixture> {
    const SwiftRegistry = createSwiftRegistry<Customer, readonly [typeof Customers]>({
      inject: [Customers],
      url: () => 'https://swift.example.com/',
      scopes: ['acme'],
      publishToken: () => PUBLISH_TOKEN,
      authenticate: (token, _client, found) => found.find(token),
      canRead: (customer, name) => customer.packages.includes(name),
      store: found => found.store,
      artifacts: found => found.artifacts,
      downloaded: (download, found) => found.record(download),
      realm: 'acme',
      lockout: { attempts: 3 },
      ...options,
    });

    @Module({ controllers: [ApiController], providers: [{ provide: Customers, useValue: customers }, SwiftRegistry] })
    class AppModule {}

    const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = testing.createNestApplication({ logger: false });
    (app.getHttpAdapter().getInstance() as { set(key: string, value: unknown): void }).set('trust proxy', true);
    app.use(SwiftRegistry.handler(app));
    await app.listen(port, '127.0.0.1');

    return new SwiftFixture(app, customers, (app.getHttpServer() as { address(): { port: number } }).address().port);
  }

  static sha256(content: string | Buffer, encoding: 'hex' | 'base64' = 'hex'): string {
    return createHash('sha256').update(content).digest(encoding);
  }

  /** The source archive of a package: a folder with a `Package.swift`, and more files in it */
  static archive(files: readonly ZipFile[] = [], manifest = MANIFEST): Buffer {
    return zipOf([{ path: 'sdk/', mode: 0o040755 }, { path: 'sdk/Package.swift', content: manifest }, ...files]);
  }

  /** The body of a publish, as `swift` writes it */
  static multipart(parts: readonly Part[], boundary = SwiftFixture.BOUNDARY): Buffer {
    return Buffer.concat([
      ...parts.flatMap(({ name, content, headers = [`Content-Disposition: form-data; name="${name}"`, 'Content-Type: application/octet-stream', 'Content-Transfer-Encoding: binary'] }) => [
        Buffer.from(`--${boundary}\r\n${headers.join('\r\n')}\r\n\r\n`),
        Buffer.from(content as string),
        Buffer.from('\r\n'),
      ]),
      Buffer.from(`--${boundary}--\r\n`),
    ]);
  }

  call(method: string, path: string, options: CallOptions = {}): Promise<Answer> {
    return this.#client.call(method, path, options);
  }

  get(path: string, options: CallOptions = {}): Promise<Answer> {
    return this.call('GET', path, { token: 'token-a', ...options });
  }

  put(path: string, body: CallOptions['body'], { headers, ...options }: CallOptions = {}): Promise<Answer> {
    return this.call('PUT', path, { token: PUBLISH_TOKEN, body, headers: { 'content-type': `multipart/form-data;boundary="${SwiftFixture.BOUNDARY}"`, ...headers }, ...options });
  }

  /** Publishes a version as `swift package-registry publish` does */
  publish(path: string, archive = SwiftFixture.archive(), metadata?: unknown, options: CallOptions = {}): Promise<Answer> {
    const parts = [{ name: 'source-archive', content: archive }, ...(metadata === undefined ? [] : [{ name: 'metadata', content: JSON.stringify(metadata) }])];

    return this.put(path, SwiftFixture.multipart(parts), options);
  }

  close(): Promise<void> {
    (this.app.getHttpServer() as { closeAllConnections(): void }).closeAllConnections();

    return this.app.close();
  }
}
