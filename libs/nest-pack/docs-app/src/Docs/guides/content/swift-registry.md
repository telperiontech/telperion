## A private Swift package registry next to the API

`createSwiftRegistry(options)` serves a product's private Swift packages, e.g. a commercial iOS SDK, from a host of its own (`swift.example.com`) in the same service as the API. Customers set it for the product's scope and sign in with their token:

```bash
# in the folder of the customer's package, or with --global for all projects, e.g. an Xcode project without a Package.swift
swift package-registry set https://swift.example.com/ --scope acme
# asks for the token and keeps it in the Keychain, where Xcode finds it too
swift package-registry login https://swift.example.com/
```

```swift
// Package.swift of a customer
dependencies: [.package(id: "acme.sdk", from: "1.2.0")],
targets: [.target(name: "App", dependencies: [.product(name: "AcmeSdk", package: "acme.sdk")])]
```

Requests for the registry's host are answered by the registry; every other request goes on to the API.

```typescript
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createSwiftRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/swift-registry';

export const SwiftRegistry = createSwiftRegistry({
  inject: [ConfigService, CustomerTokens, TypeOrmSwiftStore],
  url: (config: ConfigService) => config.getOrThrow('SWIFT_PUBLIC_URL'), // https://swift.example.com/
  scopes: ['acme'],
  publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
  // looks the token up by its hash, checks its expiry and revocation
  authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
  canRead: (customer, name) => customer.packages.includes(name), // 'acme.sdk', in lower case
  store: (_config, _tokens, store: TypeOrmSwiftStore) => store,
  artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
  downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
  realm: 'acme',
  unauthorized: { missing: 'Sign in with your Acme token: see https://docs.example.com/install' },
});

@Module({ providers: [CustomerTokens, TypeOrmSwiftStore, SwiftRegistry] })
export class AppModule {}

// main.ts: before the body parsers
await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [SwiftRegistry] });
```

## What stays with the product

- **Tokens:** `authenticate(token)` gives the reader of a customer's token, or nothing (**401**). The fixed `publishToken` of CI is the only one that publishes.
- **Entitlements:** `canRead(reader, name)` decides which packages (`acme.sdk`) a reader resolves. The others answer as packages that don't exist.
- **Storage:** a `SwiftPackageStore` keeps the versions, a `StreamedArtifactStorage` the archives. `FilesystemArtifactStorage` can be shared with an npm or Maven registry.
- **Downloads:** `downloaded(download)` records who downloaded which version.

## An XCFramework in the package

A package can hold its XCFramework, so customers download one archive with their token and nothing else:

```swift
// swift-tools-version:5.9
import PackageDescription

let package = Package(
  name: "sdk",
  platforms: [.iOS(.v15)],
  products: [.library(name: "AcmeSdk", targets: ["AcmeSdk"])],
  targets: [
    .target(name: "AcmeSdk", dependencies: ["AcmeCore"]), // e.g. @_exported import AcmeCore
    .binaryTarget(name: "AcmeCore", path: "AcmeCore.xcframework"),
  ]
)
```

## Publishing

```bash
# the token: machine swift.example.com login token password <the publish token>
swift package-registry publish acme.sdk 1.2.3 --url https://swift.example.com/ --metadata-path package-metadata.json --netrc --netrc-file publish.netrc --disable-keychain
```

A version is published in one request and becomes visible once its archive was checked: one folder with a `Package.swift`, and no path or symbolic link that leads out of it. From then on it never changes: the same archive again is fine, any other content answers **409**. Clients pin the checksums of the archive and of `Package.swift`.

Signed packages are served with their signature, which the clients check. Unsigned ones are accepted with a warning.

`MemorySwiftPackageStore` and `MemoryArtifactStorage` of `@telperion/nest-pack/swift-registry/testing` keep everything in memory for tests and local development.
