import { createHash } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import type { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';

import { Controller, Get, type INestApplication, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import type { StreamedArtifactStorage } from '../../src/maven-registry/artifact-storage';
import { createMavenRegistry } from '../../src/maven-registry/create-maven-registry';
import type { MavenRegistryOptions } from '../../src/maven-registry/maven-registry-options';
import { MemoryArtifactStorage, MemoryMavenPackageStore } from '../../src/maven-registry/testing';

/** A customer, as the product knows them */
export interface Customer {
  id: string;
  packages: readonly string[];
}

/** What a request is answered with */
export interface Answer {
  status: number;
  reason: string;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
  text: string;
}

/** How a request is sent */
export interface CallOptions {
  token?: string;
  host?: string;
  ip?: string;
  headers?: Record<string, string>;
  body?: string | Buffer | Readable;
}

export const PUBLISH_TOKEN = 'p'.repeat(32);

/** The customers' tokens, their downloads and the registry's storage */
@Injectable()
export class Customers {
  readonly downloads: unknown[] = [];
  readonly store = new MemoryMavenPackageStore();
  artifacts: StreamedArtifactStorage = new MemoryArtifactStorage();
  failDownloads = false;
  private readonly tokens: Record<string, Customer> = {
    'token-a': { id: 'a', packages: ['com.acme:sdk', 'com.acme.android:camera'] },
    'token-b': { id: 'b', packages: ['com.acme:other'] },
  };

  /** The keys of the stored files */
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

/** A service with a Maven registry on `maven.example.com`, and a client of it */
export class MavenFixture {
  static #ip = 0;
  /** Each fixture is its own client, so the lockout of one does not reach the others */
  readonly #client = `10.0.0.${++MavenFixture.#ip}`;

  private constructor(
    readonly app: INestApplication,
    readonly customers: Customers,
    readonly port: number,
  ) {}

  static async start(options: Partial<MavenRegistryOptions<Customer, readonly [typeof Customers]>> = {}, customers = new Customers()): Promise<MavenFixture> {
    const MavenRegistry = createMavenRegistry<Customer, readonly [typeof Customers]>({
      inject: [Customers],
      url: () => 'http://maven.example.com/',
      groups: ['com.acme'],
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

    @Module({ controllers: [ApiController], providers: [{ provide: Customers, useValue: customers }, MavenRegistry] })
    class AppModule {}

    const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = testing.createNestApplication({ logger: false });
    (app.getHttpAdapter().getInstance() as { set(key: string, value: unknown): void }).set('trust proxy', true);
    app.use(MavenRegistry.handler(app));
    await app.listen(0, '127.0.0.1');

    return new MavenFixture(app, customers, (app.getHttpServer() as { address(): { port: number } }).address().port);
  }

  static basic(token: string): string {
    return `Basic ${Buffer.from(`any:${token}`).toString('base64')}`;
  }

  static digest(algorithm: string, content: string | Buffer): string {
    return createHash(algorithm).update(content).digest('hex');
  }

  /** A POM of `group:artifact:version`, with more elements */
  static pom(group: string, artifact: string, version: string, more = ''): string {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion><groupId>${group}</groupId><artifactId>${artifact}</artifactId><version>${version}</version>${more}</project>`;
  }

  /** The `maven-metadata.xml` a client uploads at the end */
  static metadata(group: string, artifact: string, versions: readonly string[]): string {
    return `<?xml version="1.0" encoding="UTF-8"?><metadata><groupId>${group}</groupId><artifactId>${artifact}</artifactId><versioning><versions>${versions.map(version => `<version>${version}</version>`).join('')}</versions></versioning></metadata>`;
  }

  /** Sends a request with a Host header of its own (fetch does not allow one) and its path as it is */
  call(method: string, path: string, { token, host = 'maven.example.com', ip = this.#client, headers = {}, body }: CallOptions = {}): Promise<Answer> {
    return new Promise((resolve, reject) => {
      const content = typeof body === 'string' ? Buffer.from(body) : body;
      const request = httpRequest(
        {
          host: '127.0.0.1',
          port: this.port,
          method,
          path,
          headers: {
            host,
            'x-forwarded-for': ip,
            ...(token ? { authorization: MavenFixture.basic(token) } : {}),
            ...(Buffer.isBuffer(content) ? { 'content-length': String(content.length) } : {}),
            ...headers,
          },
        },
        response =>
          void buffer(response)
            .then(answer => resolve({ status: response.statusCode ?? 0, reason: response.statusMessage ?? '', headers: response.headers, body: answer, text: answer.toString('utf8') }), reject)
            // An answer can come before the upload is sent: nobody is interested in the rest
            .finally(() => request.destroy()),
      );
      request.on('error', reject);

      if (content && !Buffer.isBuffer(content)) {
        content.pipe(request);

        return;
      }
      request.end(content);
    });
  }

  get(path: string, options: CallOptions = {}): Promise<Answer> {
    return this.call('GET', path, { token: 'token-a', ...options });
  }

  put(path: string, body: CallOptions['body'], options: CallOptions = {}): Promise<Answer> {
    return this.call('PUT', path, { token: PUBLISH_TOKEN, body, ...options });
  }

  /** Publishes a version as a client does: each file, its checksums, and the metadata at the end */
  async publish(name: string, version: string, files: Record<string, string | Buffer> = {}, listed: readonly string[] = [version]): Promise<Answer[]> {
    const [group = '', artifact = ''] = name.split(':');
    const folder = `/${group.replaceAll('.', '/')}/${artifact}`;
    const prefix = `${folder}/${version}/${artifact}-${version}`;
    const uploads = Object.entries({ '.jar': `jar of ${name}:${version}`, '.pom': MavenFixture.pom(group, artifact, version), ...files });
    const requests = [
      ...uploads.flatMap(([suffix, content]) => [
        { path: `${prefix}${suffix}`, body: content },
        ...['sha1', 'md5'].map(algorithm => ({ path: `${prefix}${suffix}.${algorithm}`, body: MavenFixture.digest(algorithm, content) })),
      ]),
      { path: `${folder}/maven-metadata.xml`, body: MavenFixture.metadata(group, artifact, listed) },
      { path: `${folder}/maven-metadata.xml.sha1`, body: 'of the document the client made' },
    ];

    return requests.reduce<Promise<Answer[]>>(async (answers, { path, body }) => [...(await answers), await this.put(path, body)], Promise.resolve([]));
  }

  close(): Promise<void> {
    (this.app.getHttpServer() as { closeAllConnections(): void }).closeAllConnections();

    return this.app.close();
  }
}
