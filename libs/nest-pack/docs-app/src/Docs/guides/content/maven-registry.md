## A private Maven repository next to the API

`createMavenRegistry(options)` serves a product's private AARs and JARs, e.g. a commercial Android SDK, from a host of its own (`maven.example.com`) in the same service as the API. Customers add it to Gradle with their token as the password:

```kotlin
// settings.gradle.kts of a customer
dependencyResolutionManagement {
  repositories {
    exclusiveContent {
      forRepository {
        maven("https://maven.example.com/") {
          credentials {
            username = "token" // not looked at
            password = providers.gradleProperty("acmeToken").get() // ~/.gradle/gradle.properties
          }
        }
      }
      filter { includeGroupAndSubgroups("com.acme") }
    }
    google()
    mavenCentral()
  }
}
```

Requests for the registry's host are answered by the registry; every other request goes on to the API.

```typescript
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createMavenRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/maven-registry';

export const MavenRegistry = createMavenRegistry({
  inject: [ConfigService, CustomerTokens, TypeOrmMavenStore],
  url: (config: ConfigService) => config.getOrThrow('MAVEN_PUBLIC_URL'), // https://maven.example.com/
  groups: ['com.acme'], // and com.acme.android, …
  publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
  // looks the token up by its hash, checks its expiry and revocation
  authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
  canRead: (customer, name) => customer.packages.includes(name), // 'com.acme:sdk'
  store: (_config, _tokens, store: TypeOrmMavenStore) => store,
  artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
  downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
  realm: 'acme',
  unauthorized: { missing: 'Add your Acme token to the repository: see https://docs.example.com/install' },
});

@Module({ providers: [CustomerTokens, TypeOrmMavenStore, MavenRegistry] })
export class AppModule {}

// main.ts: before the body parsers
await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [MavenRegistry] });
```

## What stays with the product

- **Tokens:** `authenticate(token)` gives the reader of a customer's token, or nothing (**401**). The fixed `publishToken` of CI is the only one that publishes.
- **Entitlements:** `canRead(reader, name)` decides which packages (`com.acme:sdk`) a reader resolves. The others answer as packages that don't exist.
- **Storage:** a `MavenPackageStore` keeps the versions, a `StreamedArtifactStorage` the files. `FilesystemArtifactStorage` can be shared with an npm registry.
- **Downloads:** `downloaded(download)` records who downloaded which file of which version.

## Publishing

Gradle's `maven-publish` and `mvn deploy` publish with the publish token:

```kotlin
// build.gradle.kts of the library, e.g. an Android library with publishing { singleVariant("release") { withSourcesJar() } }
publishing {
  repositories {
    maven("https://maven.example.com/") {
      credentials {
        username = "publisher"
        password = providers.environmentVariable("REGISTRY_PUBLISH_TOKEN").get()
      }
    }
  }
}
```

A version becomes visible when the client ends the publish with `maven-metadata.xml` and everything the POM and the Gradle module metadata name is there. From then on it never changes: the same files again are fine, any other content answers **409**. Snapshots are refused.

`maven-metadata.xml` is written from the recorded versions, so parallel publishes don't lose one. What is uploaded but not yet published is kept by one replica, so route publishes to one.

`MemoryMavenPackageStore` and `MemoryArtifactStorage` of `@telperion/nest-pack/maven-registry/testing` keep everything in memory for tests and local development.
