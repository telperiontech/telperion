## A private npm registry next to the API

`createNpmRegistry(options)` serves a product's private packages, e.g. a commercial SDK, from a host of its own (`npm.example.com`) in the same service as the API. Customers route the product's scope to it in `.npmrc`, with their token:

```ini
@acme:registry=https://npm.example.com/
//npm.example.com/:_authToken=${ACME_TOKEN}
```

Requests for the registry's host are answered by the registry; every other request goes on to the API. The registry serves what npm needs: the packument, tarballs, publish, dist-tags, `whoami` and `ping`, for the packages of its `scopes` only.

```typescript
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createNpmRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/npm-registry';

export const NpmRegistry = createNpmRegistry({
  inject: [ConfigService, CustomerTokens, TypeOrmNpmStore],
  url: (config: ConfigService) => config.getOrThrow('REGISTRY_PUBLIC_URL'),
  scopes: ['@acme'],
  publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
  authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
  canRead: (customer, name) => customer.packages.includes(name),
  username: customer => `customer-${customer.id}`,
  store: (_config, _tokens, store: TypeOrmNpmStore) => store,
  artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
  downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
  // a value, or read from the same providers
  realm: 'acme',
  maxPublishBytes: (config: ConfigService) => config.get('REGISTRY_MAX_PUBLISH_BYTES', createNpmRegistry.MAX_PUBLISH_BYTES),
  unauthorized: { missing: 'Add your Acme token to .npmrc' },
});

// main.ts: the registry reads its own publish bodies, so it comes before the body parsers
await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [NpmRegistry] });
```

## What stays with the product

The registry is generic; the product keeps what is its own behind the options:

- **Tokens:** `authenticate(token)` gives the reader of a customer's token, or nothing (**401**, with the `realm` and the `unauthorized` messages, which can name the product). The fixed `publishToken` of CI is the only one that publishes and changes dist-tags.
- **Entitlements:** `canRead(reader, name)` decides which packages a reader installs. The others answer **404**, like unknown packages, so their existence is not revealed.
- **Storage:** an `NpmPackageStore` keeps versions and dist-tags (e.g. in Postgres), an `ArtifactStorage` the tarballs (`FilesystemArtifactStorage` on a volume). `checkWritable()` of the injected registry tells the app's health check whether new tarballs can be stored.
- **Downloads:** `downloaded(download)` records who downloaded which version from where, e.g. to spot shared tokens. A failure is logged and the install goes on.

## Immutable versions

There is no unpublish, and a version can't be published twice: the second publish answers **409**. Publishes run one at a time; the tarball is stored first and the version recorded after, and when the record fails the tarball is removed again. `addVersion` of the store must refuse a version that exists with `NpmVersionExistsError`, e.g. through a unique key on name and version.

`MemoryNpmPackageStore` and `MemoryArtifactStorage` of `@telperion/nest-pack/npm-registry/testing` keep everything in memory for tests and local development.
