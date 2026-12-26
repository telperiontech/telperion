## A gate in front of private container images

`createDockerRegistry(options)` lets customers pull a product's private images from a host of its own (`registry.example.com`), in the same service as the API. They sign in with their token as the password; the user name is free:

```sh
docker login registry.example.com
docker pull registry.example.com/server:1.2.3
```

The images stay in the registry the release pushes them to, e.g. GitHub's, which can't give access per customer. The gate reads them there with one token of the product and decides who gets what. It is read-only: a push is refused.

```typescript
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createDockerRegistry, GhcrImageSource } from '@telperion/nest-pack/docker-registry';

export const DockerRegistry = createDockerRegistry({
  inject: [ConfigService, CustomerTokens],
  url: (config: ConfigService) => config.getOrThrow('REGISTRY_PUBLIC_URL'),
  source: (config: ConfigService) => new GhcrImageSource({ token: config.getOrThrow('GHCR_TOKEN') }),
  // registry.example.com/server is ghcr.io/acme-corp/server
  images: { server: 'acme-corp/server', worker: 'acme-corp/worker' },
  authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
  canPull: (customer, name) => customer.images.includes(name),
  downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
  // a value, or read from the same providers
  realm: 'acme',
  unauthorized: { invalid: 'This Acme token is not valid any more' },
});

await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [DockerRegistry] });
```

Give the product's token `read:packages` and nothing else.

## What stays with the product

- **Tokens:** `authenticate(token)` gives the reader of a customer's token, or nothing (**401**). It is asked on every request, so a token that ended stops the next pull. Throw a `DockerRegistryError` to refuse with a text of your own. Current Docker versions show only the status for a refused sign-in; skopeo shows the text.
- **Entitlements:** `canPull(reader, name)` decides which of the `images` a reader pulls. The others are not found, in the same words as images that don't exist.
- **Versions:** `isReleased(tag, name)` decides which tags are served: by default `1.2.3` and `v1.2.3`, not `latest` or development builds.
- **Pulls:** `downloaded(download)` records who pulled which version, once per image rather than once per layer. The pull doesn't wait for it, and a failure is only logged.

## Released versions only, by digest too

Everything the gate hands out, manifest or layer, belongs to an image a released tag leads to. Knowing the digest of a development build doesn't help.

The gate learns this from the manifests clients read on their way, so an ordinary pull costs nothing extra. A digest nobody led to yet, e.g. one pinned in a Compose file, is looked for in the released tags, newest first; for an image with very many versions that takes a few seconds, once. What was learnt is kept for an hour per replica, so a version withdrawn at the source can be pulled by digest for up to an hour. A new version can be pulled by tag at once, and by digest within a minute.

## Layers don't pass through the service

GitHub answers a layer with a signed, short-lived link to its storage. The gate hands the link on, Docker downloads from there, and the product's token never leaves the service. A source without links is streamed.

A source that fails is never answered as "not found", which would send customers looking for a mistake of their own:

| At the source | The client gets |
| --- | --- |
| limits requests | **429**, with its `Retry-After` |
| doesn't answer in time, or **503** | **503** |
| unreachable, refuses the product's token, or any other failure | **502** |

The reason is in the service's log, without tokens or signed links.

## Another source

An `ImageSource` has three methods: `manifest`, `blob` (a link or a stream) and `tags`. What doesn't exist is `undefined`; throw an `ImageSourceError` when the source can't tell. `MemoryImageSource` of `@telperion/nest-pack/docker-registry/testing` keeps images in memory for tests and local development.
