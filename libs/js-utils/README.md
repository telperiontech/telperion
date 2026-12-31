# @telperion/js-utils
Javascript utility functions for web development

[![npm](https://img.shields.io/npm/v/@telperion/js-utils.svg)](https://www.npmjs.com/package/@telperion/js-utils)
[![npm](https://img.shields.io/npm/dm/@telperion/js-utils.svg)](https://www.npmjs.com/package/@telperion/js-utils)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=js-utils)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=js-utils)
[![TypeScript](https://badges.frapsoft.com/typescript/version/typescript-next.svg?v=101)](https://github.com/ellerbrock/typescript-badges/)
[![npm](https://img.shields.io/npm/l/@telperion/js-utils.svg)](https://github.com/telperiontech/telperion/blob/main/LICENSE)

## Motivation

Collecting commonly used utility functions in a package.

## Goals

* Typescript support
* Tree-shaking
* No dependencies
* High performance
* Documentation
* High test coverage
* Static/Prototype method support

## Installation
* npm: `npm install @telperion/js-utils --save`
* yarn: `yarn add @telperion/js-utils`
* pnpm: `pnpm i -S @telperion/js-utils`

## Documentation

See: [open-source.telperion.tr/js-utils](https://open-source.telperion.tr/js-utils)

## Functions

### Abort Signal

#### [Linked Abort Controller](https://open-source.telperion.tr/js-utils/abort-signal/linked-abort-controller)
Creates an `AbortController` that also aborts when a parent signal aborts (with its reason). Aborting it does not touch the parent, so work can stop with its caller or on its own. Works where `AbortSignal.any` doesn't, and stops listening to the parent once aborted.

```typescript
import { linkedAbortController } from "@telperion/js-utils/abort-signal";

const controller = linkedAbortController(signal);

target.addEventListener('change', onChange, { signal: controller.signal });
controller.abort(); // stops this listener only
```

### Array

#### [Async Map](https://open-source.telperion.tr/js-utils/modules/_array_async_map_.html)
Maps an array, or a promise of an array, with a mapper that may return a value or a promise

```typescript
import { asyncMap } from "@telperion/js-utils/array";

const array = [1, 2, 3];

const result = await asyncMap(array, async value => {
 return await addOneAfterASecond(value);
});

console.log(result); // [2, 3, 4]

// A promised array and a synchronous mapper work too:
const names = await asyncMap(fetchUsers(), user => user.name);
// same as (await fetchUsers()).map(user => user.name)
```

#### [Chosen Or First](https://open-source.telperion.tr/js-utils/modules/_array_chosen_or_first_.html)
The item whose key equals the chosen key when the list has it, else the first item, else `null`: e.g. the active workspace from a stored id and the loaded list

```typescript
import { chosenOrFirst } from "@telperion/js-utils/array";

const workspaces = [{ id: "a" }, { id: "b" }];

chosenOrFirst(workspaces, "b", workspace => workspace.id); // { id: "b" }
chosenOrFirst(workspaces, "z", workspace => workspace.id); // { id: "a" }
chosenOrFirst([], "b", (workspace: { id: string }) => workspace.id); // null
```

#### [Chunk](https://open-source.telperion.tr/js-utils/array/chunk)
Splits an array into lists of at most `size` items, in order. Throws a `RangeError` when `size` is not a whole number from 1.

```typescript
import { chunk } from "@telperion/js-utils/array";

chunk([1, 2, 3, 4, 5], 2); // [[1, 2], [3, 4], [5]]

// Or as a method of every array
import "@telperion/js-utils/array/proto/chunk";

[1, 2, 3, 4, 5].chunk(2); // [[1, 2], [3, 4], [5]]
```

#### [Compact](https://open-source.telperion.tr/js-utils/modules/_array_compact_.html)
Filters falsy values of an array

```typescript
import { compact } from "@telperion/js-utils/array";

const arr = [undefined, "", false, 0, 1, "1", null];
const compacted = compact(arr); // [1, "1"];

// The result type drops the falsy members of the element type
declare const track: MediaStreamTrack | null;
const tracks = compact([track]); // MediaStreamTrack[]
```

#### [Difference](https://open-source.telperion.tr/js-utils/modules/_array_difference_.html)
Gets the difference of the two arrays or sets

```typescript
import { difference } from "@telperion/js-utils/array";

const base = ["a", "b", "c", "d", "a", "b", "c", "d"];

difference(base, ["a", "b"]); // ["c", "d", "c", "d"]
difference(base, ["a", "b"], true); // ["c", "d", "a", "b", "c", "d"]
```

Values compare as in a `Set`, so `NaN` is found too.

#### [Drain](https://open-source.telperion.tr/js-utils/array/drain)
Takes the items out of an array one by one until it is empty. Items added while the loop runs are taken as well, so it suits a queue or the nodes still to visit.

```typescript
import { drain } from "@telperion/js-utils/array";

const pending = [root];

for (const folder of drain(pending)) {
  pending.push(...folder.children); // visited too
}
```

#### [Find By Key](https://open-source.telperion.tr/js-utils/modules/_array_find_by_key_.html)
Finds an object in an array by matching the value set on the key

```typescript
import { findByKey } from "@telperion/js-utils/array";

const array = [{a: 1}, {a: 2}, {a: 3}];

findByKey(array, "a", 2); // {a: 2}
```

#### [Gather](https://open-source.telperion.tr/js-utils/modules/_array_gather_.html)
Groups array items by a specified key into a Map

```typescript
import { gather } from "@telperion/js-utils/array";

const users = [
  { role: "admin", name: "Alice" },
  { role: "user", name: "Bob" },
  { role: "admin", name: "Charlie" },
];

const grouped = gather(users, "role");
// Map {
//   "admin" => [{ role: "admin", name: "Alice" }, { role: "admin", name: "Charlie" }],
//   "user" => [{ role: "user", name: "Bob" }]
// }
```

#### [Intersection](https://open-source.telperion.tr/js-utils/modules/_array_intersection_.html)
Gets the intersection of the two arrays or sets

```typescript
import { intersection } from "@telperion/js-utils/array";

const base = ["a", "b", "c", "d", "a", "b", "c", "d"];

intersection(base, ["a", "b", "x"]); // ["a", "b", "a", "b"]
intersection(base, ["a", "b", "x"], false); // ["a", "b"]
```

#### [Limit](https://open-source.telperion.tr/js-utils/modules/_array_limit_.html)
Returns first `n` children of an array

```typescript
import { limit } from "@telperion/js-utils/array";

const array = ["a", "b", "c", "d", "e", "f"];

limit(array, 3); // ["a", "b", "c"]
```

#### [Neighbours](https://open-source.telperion.tr/js-utils/array/neighbours)
The items before and after an item of a list, e.g. the previous and next page of a docs site. Both are `undefined` when the list does not have the item.

```typescript
import { neighbours } from "@telperion/js-utils/array";

const pages = ["intro", "server", "cli"];

neighbours(pages, "server"); // { previous: "intro", next: "cli" }
neighbours(pages, "intro"); // { previous: undefined, next: "server" }
neighbours(pages, "missing"); // { previous: undefined, next: undefined }

// Or as a method of every array
import "@telperion/js-utils/array/proto/neighbours";

pages.neighbours("server"); // { previous: "intro", next: "cli" }
```

#### [Remove](https://open-source.telperion.tr/js-utils/modules/_array_remove_.html)
Removes an item from an array

```typescript
import { remove } from "@telperion/js-utils/array";

const array = ["a", "b", "c", "a", "b", "c"];

remove(array, "b"); // ["a", "c", "a", "b", "c"]
remove(array, "b", true); // ["a", "c", "a", "c"]
```

#### [Replace](https://open-source.telperion.tr/js-utils/modules/_array_replace_.html)
Replaces an item with passed one of an array

```typescript
import { replace } from "@telperion/js-utils/array";

const array = ["a", "b", "c", "a", "b", "c"];

replace(array, "b", "x"); // ["a", "x", "c", "a", "b", "c"]
replace(array, {startingIndex: 3, deleteCount: 1, itemsToReplace: ['x', 'y']}); // ["a", "b", "c", "x", "y", "b", "c"];

const config = new Map();
config.set("a", "x")
config.set("b", "y");

replace(array, {itemsToReplace: config}); // ["x", "y", "c", "a", "b", "c"];
replace(array, {itemsToReplace: config, multi: true}); // ["x", "y", "c", "x", "y", "c"];
```

#### [Slice After](https://open-source.telperion.tr/js-utils/modules/_array_slice_after_.html)
Returns the items located after the first occurrence of the given item

```typescript
import { sliceAfter } from "@telperion/js-utils/array";

const fruits = ["apple", "grapes", "banana", "melon", "orange"];

sliceAfter(fruits, "banana"); // ["melon", "orange"]
sliceAfter(fruits, "kiwi"); // []
```

#### [Slice Before](https://open-source.telperion.tr/js-utils/modules/_array_slice_before_.html)
Returns the items located before the first occurrence of the given item

```typescript
import { sliceBefore } from "@telperion/js-utils/array";

const fruits = ["apple", "grapes", "banana", "melon", "orange"];

sliceBefore(fruits, "melon"); // ["apple", "grapes", "banana"]
sliceBefore(fruits, "kiwi"); // []
```

#### [Uniquify](https://open-source.telperion.tr/js-utils/modules/_array_uniquify_.html)
Removes repeated items from the array

```typescript
import { uniquify } "@telperion/js-utils/array";

const array = ["a", "b", "c", "a", "b", "c"];

uniquify(array); // ["a", "b", "c"]
```

#### [Uniquify By Key](https://open-source.telperion.tr/js-utils/modules/_array_uniquify_by_key_.html)
Removes objects from the array which the value of its specifed key included before by another

```typescript
import { uniquifyByKey } "@telperion/js-utils/array";

const array = [{a: 1}, {a: 1}, {a: 2}, {a: 3}, {a: 3}, {a: 4}];

uniquifyByKey(array, 'a'); // [{a: 1}, {a: 2}, {a: 3}, {a: 4}]
```

### Async Iterator

Building blocks for async iterators over callback sources (events, observers) that end at once on an `AbortSignal`, `break` or `return()`, even while a `next()` is waiting, and for handing an async iterator to web streams.

#### [Abortable Queue](https://open-source.telperion.tr/js-utils/async-iterator/abortable-queue)
A push-to-pull bridge: callbacks `push` values, a `for await` loop pulls them in order (or only the latest with `latestOnly`). The iteration ends when the signal aborts.

```typescript
import { AbortableQueue } from "@telperion/js-utils/async-iterator";

const queue = new AbortableQueue<Event>({ signal: controller.signal, latestOnly: true });

window.addEventListener('resize', queue.push, { signal: controller.signal });

for await (const event of queue) { /* … */ }
```

#### [Abortable Generator](https://open-source.telperion.tr/js-utils/async-iterator/abortable-generator)
Wraps such an iterable into an async generator. The body gets one signal, `ended`, that aborts on the caller's signal, `break`, `return()` (also before the first `next()` and while one waits) and at the end; release what the body opens on it.

```typescript
import { AbortableQueue, abortableGenerator } from "@telperion/js-utils/async-iterator";

const messages = (port: MessagePort, signal?: AbortSignal) =>
  abortableGenerator(signal, ended => {
    const queue = new AbortableQueue<MessageEvent>({ signal: ended });

    port.addEventListener('message', queue.push, { signal: ended });
    port.start();

    return queue;
  });
```

#### [Async Iterable to Readable Stream](https://open-source.telperion.tr/js-utils/async-iterator/async-iterable-to-readable-stream)
Turns an async iterable (an async generator, a queue, a database cursor) into a pull-based `ReadableStream`: `next()` runs only while a read waits, so a slow reader holds the source back. The iterator's error errors the stream; cancelling it (or aborting the optional `signal`) calls the iterator's `return()`, so the source releases what it holds. The same implementation runs in every engine, since `ReadableStream.from` is not available everywhere yet. For Observables, see `toReadableStream` in `@telperion/rx-utils`.

```typescript
import { asyncIterableToReadableStream } from "@telperion/js-utils/async-iterator";

async function* chunks(count: number) {
  for (let index = 0; index < count; index++) yield await readChunk(index);
}

new Response(asyncIterableToReadableStream(chunks(10), { signal }));
```

### Bytes

Work on `Uint8Array`s in every JS environment (browsers, Node.js, Deno, Bun, workers). The codecs use the native `Uint8Array.fromBase64`/`toBase64`/`fromHex`/`toHex` where the engine has them, else `atob`/`btoa`.

#### [Base64](https://open-source.telperion.tr/js-utils/bytes/base64-to-bytes)
`base64ToBytes` decodes standard base64, padded or not. `bytesToBase64` encodes as standard, padded base64.

```typescript
import { base64ToBytes, bytesToBase64 } from "@telperion/js-utils/bytes";

bytesToBase64(new TextEncoder().encode('foobar')); // 'Zm9vYmFy'
base64ToBytes('Zm8'); // Uint8Array [102, 111]
```

#### [Base64url](https://open-source.telperion.tr/js-utils/bytes/base64-url-to-bytes)
`bytesToBase64Url` encodes as unpadded base64url (JWTs, WebAuthn, URLs). `base64UrlToBytes` decodes base64url or standard base64, padded or not.

```typescript
import { base64UrlToBytes, bytesToBase64Url } from "@telperion/js-utils/bytes";

bytesToBase64Url(new Uint8Array([251, 255])); // '-_8'
base64UrlToBytes('-_8'); // Uint8Array [251, 255]
base64UrlToBytes('+/8='); // Uint8Array [251, 255]
```

#### [Hex](https://open-source.telperion.tr/js-utils/bytes/bytes-to-hex)
`bytesToHex` encodes as lowercase hex. `hexToBytes` decodes upper or lower case hex and throws a `SyntaxError` on an odd length or a non-hex character.

```typescript
import { bytesToHex, hexToBytes } from "@telperion/js-utils/bytes";

bytesToHex(new Uint8Array([0, 15, 255])); // '000fff'
hexToBytes('DEADBEEF'); // Uint8Array [222, 173, 190, 239]
```

#### [Bytes Equal](https://open-source.telperion.tr/js-utils/bytes/bytes-equal)
Compares two byte arrays in constant time, for signatures, MACs and tokens. The length is not treated as secret: arrays of different lengths return `false` at once, so compare values of a public or fixed length.

```typescript
import { bytesEqual, hexToBytes } from "@telperion/js-utils/bytes";

bytesEqual(hexToBytes(receivedDigest), expectedDigest);
```

#### [Collect Bytes](https://open-source.telperion.tr/js-utils/bytes/collect-bytes)
Reads a source of byte chunks (a Node.js request or file stream, a web `body`) into one `Uint8Array`, up to a required limit. Stops at the first chunk that goes over it, releases the source and rejects with a `ByteLimitError`.

```typescript
import { ByteLimitError, collectBytes } from "@telperion/js-utils/bytes";
import { catchInstance } from "@telperion/js-utils/error";

const bytes = await collectBytes(request.body ?? [], { limit: 1_048_576 });

// An answer of your own for a body that is too large
const body = await collectBytes(request, { limit: 1_048_576 }).catch(catchInstance(ByteLimitError, () => null));
```

#### [Compare Bytes](https://open-source.telperion.tr/js-utils/bytes/compare-bytes)
Lexicographic order of two byte arrays, for `sort`. A prefix comes before the longer array. Not constant time.

```typescript
import { compareBytes } from "@telperion/js-utils/bytes";

[new Uint8Array([1, 2]), new Uint8Array([1])].sort(compareBytes); // [[1], [1, 2]]
```

#### [To Array Buffer](https://open-source.telperion.tr/js-utils/bytes/to-array-buffer)
Copies exactly the bytes a view covers into a new `ArrayBuffer` (a `subarray`'s `.buffer` holds the whole underlying buffer).

```typescript
import { toArrayBuffer } from "@telperion/js-utils/bytes";

const view = new Uint8Array([1, 2, 3, 4]).subarray(1, 3);
await crypto.subtle.digest('SHA-256', toArrayBuffer(view)); // hashes [2, 3] only
```

### Class

#### [Mixin](https://open-source.telperion.tr/js-utils/modules/_class_mixin_.html)
Creates a class that combines two classes using the mixin pattern

```typescript
import { mixin } from "@telperion/js-utils/class";

class Timestamped {
  timestamp = Date.now();
  getAge() {
    return Date.now() - this.timestamp;
  }
}

class User {
  constructor(public name: string) {}
  greet() {
    return `Hello, ${this.name}`;
  }
}

class TimestampedUser extends mixin(User, Timestamped) {}

const user = new TimestampedUser(['John'], []);
console.log(user.greet()); // "Hello, John"
console.log(user.getAge()); // Time since creation
```

### Color

Hex colours, their OKLab mixes, the WCAG 2 contrast between them and how far apart they look, also to colour-blind readers, e.g. to check that text stays readable on a brand colour or that chart colours stay apart.

#### [Hex To RGB](https://open-source.telperion.tr/js-utils/color/hex-to-rgb)
The red, green and blue channels (`0`–`255`) of a `#rrggbb` or `#rgb` colour, in any case. Anything else throws a `RangeError`.

```typescript
import { hexToRgb } from "@telperion/js-utils/color";

hexToRgb('#0f766e'); // [15, 118, 110]
hexToRgb('#FFF'); // [255, 255, 255]
```

#### [RGB To Hex](https://open-source.telperion.tr/js-utils/color/rgb-to-hex)
The lowercase `#rrggbb` of red, green and blue channels, each rounded and kept within `0`–`255`: the reverse of `hexToRgb`.

```typescript
import { rgbToHex } from "@telperion/js-utils/color";

rgbToHex([15, 118, 110]); // '#0f766e'
```

#### [Mix OKLab](https://open-source.telperion.tr/js-utils/color/mix-oklab)
Two colours mixed in OKLab as CSS `color-mix(in oklab, first <weight>, second)` computes them, clipped to sRGB and rounded to 8 bits a channel. `weight` is the share of the first colour, `0`–`1`. Use it to compute in code the shades a stylesheet mixes, e.g. to check their contrast in a test.

```typescript
import { contrastRatio, mixOklab } from "@telperion/js-utils/color";

const shade = mixOklab('#1f5aa6', '#ffffff', 0.6); // '#789bcc': color-mix(in oklab, #1f5aa6 60%, white)
contrastRatio(shade, '#111111'); // ≈ 6.62
```

#### [Relative Luminance](https://open-source.telperion.tr/js-utils/color/relative-luminance)
The relative luminance of a colour as WCAG 2 defines it, `0` for black to `1` for white.

```typescript
import { relativeLuminance } from "@telperion/js-utils/color";

relativeLuminance('#0f766e'); // ≈ 0.142
```

#### [Contrast Ratio](https://open-source.telperion.tr/js-utils/color/contrast-ratio)
The WCAG 2 contrast ratio of two colours, `1` to `21` (the `x` of `x:1`), in either order. `WCAG_CONTRAST` holds the thresholds: `AA` 4.5 and `AALarge` 3 (text, level AA), `AAA` 7 and `AAALarge` 4.5 (text, level AAA), `NonText` 3 (interface components and graphics).

```typescript
import { contrastRatio, WCAG_CONTRAST } from "@telperion/js-utils/color";

contrastRatio('#0f766e', '#ffffff'); // ≈ 5.47
const readable = contrastRatio(brandColor, '#ffffff') >= WCAG_CONTRAST.AA;
```

#### [OKLab](https://open-source.telperion.tr/js-utils/color/oklab)
A hex colour in OKLab (`toOklab`) and OKLCH (`toOklch`: lightness, chroma, hue in degrees), and back (`fromOklab`, clipped to sRGB and rounded). OKLab is perceptually uniform, so distances in it say how alike two colours look.

```typescript
import { fromOklab, toOklab, toOklch } from "@telperion/js-utils/color";

toOklch('#257de0'); // ≈ [0.592, 0.171, 255]
fromOklab(toOklab('#257de0')); // '#257de0'
```

#### [Color Vision](https://open-source.telperion.tr/js-utils/color/color-vision)
A colour as a reader with protanopia, deuteranopia or tritanopia sees it (`'protan'`, `'deutan'`, `'tritan'`; `'normal'` leaves it alone), by the Machado, Oliveira and Fernandes (2009) matrices at severity 1.

```typescript
import { simulateColorVision } from "@telperion/js-utils/color";

simulateColorVision('#d9302f', 'deutan'); // the dull olive a deuteranope sees
```

#### [Delta E](https://open-source.telperion.tr/js-utils/color/delta-e)
How far apart two colours look: their OKLab distance ×100 (`0` the same, about `100` black to white), for normal vision or after simulating a colour-vision deficiency. Chart colours want neighbours at least `15` apart, and `8` for colour-blind readers.

```typescript
import { deltaE } from "@telperion/js-utils/color";

deltaE('#d9302f', '#008a17'); // well apart…
deltaE('#d9302f', '#008a17', 'deutan'); // …much closer for a deuteranope
```

### Crypto

Web Crypto helpers that run in browsers (secure contexts), Node.js 19+, Deno, Bun and workers, random codes for people to read, and a SHA-256 for large contents that needs no Web Crypto.

#### [Get Subtle](https://open-source.telperion.tr/js-utils/crypto/get-subtle)
Returns `crypto.subtle`, or throws an error that says why it is missing (browsers expose it only on HTTPS and `localhost`).

```typescript
import { getSubtle } from "@telperion/js-utils/crypto";

const digest = await getSubtle().digest('SHA-256', data);
```

#### [HMAC SHA-256](https://open-source.telperion.tr/js-utils/crypto/hmac-sha256)
HMAC-SHA256 of a string or bytes, or of a list of parts signed as their concatenation. Strings are UTF-8 encoded. Pair it with `bytesEqual` to check webhook signatures, e.g. Paddle's `Paddle-Signature: ts=<ts>;h1=<hex>`:

```typescript
import { bytesEqual, hexToBytes } from "@telperion/js-utils/bytes";
import { hmacSha256 } from "@telperion/js-utils/crypto";

const valid = bytesEqual(hexToBytes(h1), await hmacSha256(secret, [`${ts}:`, rawBody]));
```

#### [JWT Chain](https://open-source.telperion.tr/js-utils/crypto/jwt-chain)
Verifies a chain of Ed25519 (`EdDSA`) JWTs offline: the first link is signed by a root key, each later link by the key the previous link yields. `fold(jwts, seed, step)` checks every link (three JSON segments, `alg` is `EdDSA`, a `kid` in the header or claims matches the signer's `kid` when it has one, then the signature) and lets `step` turn the signer and the verified link into the next signer. Failures reject with a `JwtChain.Error` carrying a `reason` and the link's `index`. Successful verifications are cached per key, `kid` and JWT until `clear()`.

```typescript
import { JwtChain } from "@telperion/js-utils/crypto";

const jwtChain = new JwtChain();

const last = await jwtChain.fold(jwts, { key: ROOT_KEY_BASE64, kid: 'root' }, (signer, link, { last }) => ({
  key: String(link.claims['key'] ?? signer.key),
  kid: link.claims['sub'] as string | undefined,
}));
```

#### [PKCE Challenge](https://open-source.telperion.tr/js-utils/crypto/pkce-challenge)
The PKCE `S256` challenge of a code verifier (RFC 7636): its SHA-256 as base64url. It runs on Web Crypto, so it returns a Promise; `@telperion/node-utils/crypto` has the synchronous one for servers.

```typescript
import { pkceChallenge, randomToken } from "@telperion/js-utils/crypto";

const verifier = randomToken();
const challenge = await pkceChallenge(verifier); // send with code_challenge_method=S256
```

#### [Random Code](https://open-source.telperion.tr/js-utils/crypto/random-code)
A random code for people to read, print or type, with every character of the alphabet equally likely. The default `READABLE_ALPHABET` has 21 lower-case letters and digits that nobody takes for one another on paper. Needs no secure context. A short code can be guessed (9 readable characters are about 40 bits): limit the attempts, and use a long random token for secrets.

```typescript
import { randomCode } from "@telperion/js-utils/crypto";

randomCode(9);               // e.g. 'k7xw3mhc9'
randomCode(6, '0123456789'); // e.g. '402913'
```

#### [Random Token](https://open-source.telperion.tr/js-utils/crypto/random-token)
An unguessable token from secure random bytes, as base64url without padding: a PKCE code verifier, an OAuth `state`, an idempotency key. 32 bytes (43 characters) by default. Needs no secure context.

```typescript
import { randomToken } from "@telperion/js-utils/crypto";

randomToken();   // e.g. 'q3mX0v7…' (43 characters)
randomToken(16); // 22 characters
```

#### [SHA-256](https://open-source.telperion.tr/js-utils/crypto/sha256)
Incremental SHA-256 in plain TypeScript, for contents too large to hold in memory. Web Crypto's `digest` needs the whole content in one buffer; `Sha256` takes it chunk by chunk and keeps 64 bytes of it. `Sha256.of(content)` hashes a `Blob` or `File` (read in 4 MiB slices), a `ReadableStream`, or an iterable or async iterable of `Uint8Array` chunks. Chunks may be split anywhere and contents over 4 GiB are hashed correctly. No Web Crypto, secure context or WASM needed. For bytes already in memory, `getSubtle().digest` is faster.

```typescript
import { bytesToHex } from "@telperion/js-utils/bytes";
import { Sha256 } from "@telperion/js-utils/crypto";

const hex = bytesToHex(await Sha256.of(file)); // a 2 GB file, in constant memory
const digest = await Sha256.of(response.body); // a byte stream

const hasher = new Sha256();

hasher.update(header).update(body);
hasher.digest(); // 32 bytes; the hasher stays usable, more chunks may follow
```

### Error

#### [Catch Instance](https://open-source.telperion.tr/js-utils/error/catch-instance)
Makes a handler for `Promise#catch` that turns the errors of one class (and its subclasses) into a value and lets every other error pass. The handler gets the typed instance; what it does not handle is thrown again as it is, so the promise still rejects with it. As it throws, the same handler fits RxJS's `catchError` (with a handler that returns an observable or a promise) and a `catch` block.

```typescript
import { catchInstance } from "@telperion/js-utils/error";

class NotFoundError extends Error {}

const user = await loadUser(id).catch(catchInstance(NotFoundError, () => null)); // a network error still rejects
const names = await loadNames().catch(catchInstance(NotFoundError, ({ message }) => (console.warn(message), [])));

// Chain handlers to treat several classes
await save()
  .catch(catchInstance(ConflictError, () => 'taken'))
  .catch(catchInstance(NotFoundError, () => 'gone'));
```

#### [Describe Error](https://open-source.telperion.tr/js-utils/error/describe-error)
Turns any thrown value into a message for logs and wrapped errors. Never throws, always returns a string. Follows `cause` and the inner errors of an `AggregateError`.

```typescript
import { describeError } from "@telperion/js-utils/error";

describeError(new Error('boom')); // 'boom'
describeError(new Error('Request failed', { cause: new Error('ECONNRESET') })); // 'Request failed; caused by: ECONNRESET'
describeError(new AggregateError([new Error('a'), 'b'], 'All failed')); // 'All failed [a; b]'
describeError('plain'); // 'plain'
describeError({ code: 'E_FAIL' }); // '{"code":"E_FAIL"}'
```

#### [Error Rule](https://open-source.telperion.tr/js-utils/error/error-rule)
What an app says to its user about an error, as rules. A rule words the errors it knows and answers `null` for the others; `errorRules` asks several in order and is a rule itself. `errorOf` knows a class, `errorNamed` the `name` of an error, for those of the browser. Any function `(error: unknown) => string | null` is a rule too. For a log, use `describeError`.

```typescript
import { errorNamed, errorOf, errorRules } from "@telperion/js-utils/error";

const word = errorRules([
  errorOf(TransferError, ({ reason }) => TRANSFER_TEXTS[reason]), // no text for a reason: the next rule is asked
  errorNamed({ NotAllowedError: 'Allow access to the camera first.' }),
]);

show(word(error) ?? 'Something went wrong.');
```

### Fetch

#### [JSON Of](https://open-source.telperion.tr/js-utils/fetch/json-of)
The JSON of a `fetch` answer, or a `ResponseError` when the answer is not the expected one. `fetch` itself rejects only when no answer came: a 404 or a 500 looks like a success until someone checks it.

```typescript
import { catchInstance } from "@telperion/js-utils/error";
import { jsonOf, ResponseError } from "@telperion/js-utils/fetch";

const project = await jsonOf<Project>(fetch('https://api.example.com/projects/1')); // any 2xx
const problem = await jsonOf<Problem>(fetch(url, { method: 'POST', body }), { status: 409 }); // only this status

await jsonOf(fetch(url)).catch(catchInstance(ResponseError, ({ status, body }) => console.warn(status, body)));
```

An empty body (e.g. 204) is `null`. A `ResponseError` has the `status`, the `url` and the `body` (parsed when it is JSON); its message holds only the status and the address without the query. A 2xx answer whose body is not JSON throws one too. When the request itself fails, the error of `fetch` passes as it is. The value is not checked against the type you give.

### Function

#### [Debounce](https://open-source.telperion.tr/js-utils/modules/_function_debounce_.html)
Debounces a function that delays invoking until after configured time have elapsed since the last time the debounced function was invoked

```typescript
import { debounce } from "@telperion/js-utils/promise";

function foo() {
  console.log("hello");
}

for (let i = 0; i < 10; i++) {
  debounce(foo);
}

// logs "hello" only once
```

#### [Defer](https://open-source.telperion.tr/js-utils/modules/_function_defer_.html)
Delays the execution of the passed function

```typescript
import { defer } from "@telperion/js-utils/function";

const result = await defer(() => aFunctionToDeferThatReturnsHello());

console.log(result); // 'hello'
```

#### [Noop](https://open-source.telperion.tr/js-utils/modules/_function_noop_.html)
Noop function

```typescript
import { noop } from "@telperion/js-utils/function";

noop();
```

#### [Of](https://open-source.telperion.tr/js-utils/modules/_function_of_.html)
Creates a function which returns the specified value

```typescript
import { of } from "@telperion/js-utils/function";

const base = [1, 2, 5, {}, "x", "y"];

base.map(of('hi')); // ["hi", "hi", "hi", "hi", "hi", "hi"]
```

### Graph

#### [Reachable](https://open-source.telperion.tr/js-utils/graph/reachable)
The nodes reachable from the start nodes by following a `neighbours` function, the start included, in the order a breadth-first walk reaches them. Each node is visited once (linear time), and cycles end the walk. Nodes compare by `SameValueZero`, as in a `Set`.

```typescript
import { reachable } from "@telperion/js-utils/graph";

const links = new Map([["a", ["b"]], ["b", ["c"]], ["c", ["a"]], ["d", []]]);

reachable(["a"], node => links.get(node) ?? []); // Set { "a", "b", "c" }
```

#### [Connected](https://open-source.telperion.tr/js-utils/graph/connected)
Whether the nodes form one piece: every node reachable from every other by steps to neighbours within the nodes. Neighbours outside the nodes are ignored, so `neighbours` may name empty places, such as every cell next to a grid cell. No nodes, or one, are connected.

```typescript
import { connected } from "@telperion/js-utils/graph";

const beside = (key: string) => {
  const [x, y] = key.split(",").map(Number);
  return [`${x - 1},${y}`, `${x + 1},${y}`, `${x},${y - 1}`, `${x},${y + 1}`];
};

connected(["0,0", "1,0", "3,0"], beside); // false: "3,0" is apart
```

### Grid

#### [Cells Path](https://open-source.telperion.tr/js-utils/grid/cells-path)
One SVG path for the filled cells of a square grid, a unit per cell, with a rectangle for each horizontal run. Needs no DOM, so an `<svg>`, a canvas (`Path2D`) and a PDF made on a server can share it. For QR codes, pixel icons and game boards.

```typescript
import { cellsPath } from "@telperion/js-utils/grid";
import QRCode from "qrcode";

const { modules } = QRCode.create("https://example.com", { errorCorrectionLevel: "Q" });
const path = cellsPath(modules.size, (x, y) => !!modules.get(y, x));
const extent = modules.size + 2 * 4; // the white frame scanners need, 4 cells on each side

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${extent} ${extent}" shape-rendering="crispEdges"><path fill="#fff" d="M-4-4h${extent}v${extent}h-${extent}z"/><path d="${path}"/></svg>`;
```

#### [Grid Map](https://open-source.telperion.tr/js-utils/grid/grid-map)
An immutable map of values on a 2D grid of whole-number cells (`x` to the right, `y` down): a collection like `Map`, with the grid's own questions. Built on `KeyedMap`, cells keyed as `"x,y"`.

```typescript
import { GridMap } from "@telperion/js-utils/grid";

const pages = GridMap.fromJSON({ "0,0": "home", "1,0": "news", "1,1": "mail" });

pages.get(GridMap.step({ x: 0, y: 0 }, "right")); // "news"
pages.neighbours({ x: 1, y: 0 }); // [{ x: 1, y: 1 }, { x: 0, y: 0 }]: below, then left
pages.bounds(); // { left: 0, top: 0, right: 1, bottom: 1 }
pages.delete({ x: 1, y: 0 }).connected(); // false: "mail" is cut off from "home"
JSON.stringify(pages); // '{"0,0":"home","1,0":"news","1,1":"mail"}'
```

- `neighbours(point, directions?)`, `connected(directions?)` and `GridMap.direction(from, to, directions?)` go by the four sides (`GridMap.SIDES`) by default; pass `GridMap.AROUND` to count the corners too
- `GridMap.step(point, direction, by?)`, `GridMap.key(point)` and `GridMap.point(key)` work on cells; `sorted()` lists the cells in reading order
- `set` and `delete` return a new grid, or the same one when nothing changed; `toJSON()` and `GridMap.fromJSON()` keep insertion order

### Lattice

Values ordered from wide to narrow, where `meet` gives the narrower of two and `join` the wider: limits that a plan, an organization and a team each narrow, visibility levels, allow and deny lists, feature flags, or merging replicas (a CRDT merge is a `join`). Domain words (settings, policy, entitlements) stay in the app; the library only knows the structure.

#### [Lattice](https://open-source.telperion.tr/js-utils/lattice/lattice)
`meet`, `join`, `equals` and `accepts` (for values of unknown origin, e.g. stored JSON), with `within(ceiling, value)` (`value ≤ ceiling`), `meetAll` / `joinAll`, `meetSourced` (the narrowest value and the source of the last value that narrowed it), `dual()` (the order reversed) and `refine(description, accepts)` (fewer values, e.g. whole numbers ≥ 2).

Built in: `Lattice.and` (`false` narrower) and `Lattice.or` (`true` narrower) for flags, `Lattice.min` (smaller narrower, `Infinity` no limit) and `Lattice.max`, `Lattice.order([...])` (listed widest first), `Lattice.intersection()` (allow lists: fewer items narrower) and `Lattice.union()` (deny lists: more items narrower), and `Lattice.record({...})`, which combines lattices key by key (a missing key is no limit), so records of records are lattices too. Write your own with `new Lattice({ description, meet, join, accepts, equals? })`; `meet` and `join` must be associative, commutative and idempotent.

```typescript
import { Lattice } from "@telperion/js-utils/lattice";

const limits = Lattice.record({
  members: Lattice.min,
  guests: Lattice.and,
  sharing: Lattice.order(['public', 'organization', 'private']),
  fileTypes: Lattice.intersection<string>(),
});

limits.meet({ members: 50, sharing: 'public' }, { members: 10, guests: false }); // { members: 10, sharing: 'public', guests: false }
limits.within({ members: 20 }, { members: 10 }); // true
Lattice.min.meetSourced([{ value: 100, source: 'env' }, { value: 20, source: 'plan' }]); // { value: 20, source: 'plan' }
```

#### [Lattice Chain](https://open-source.telperion.tr/js-utils/lattice/lattice-chain)
Values set at several levels, widest first (instance → organization → team), where each level may only narrow the ones above. Every key is defined once with its lattice, its default and the levels that may set it (all by default); each level's values come as a layer, and several layers may share a level with their own `source` (e.g. an organization's plan and its admin).

```typescript
import { Lattice, LatticeChain } from "@telperion/js-utils/lattice";

const settings = new LatticeChain(['instance', 'organization', 'team'], {
  'members.max': { lattice: Lattice.min, default: Infinity, levels: ['organization'] },
  'guests.allowed': { lattice: Lattice.and, default: true },
});

const layers = [
  { level: 'instance', values: { 'guests.allowed': true } },
  { level: 'organization', source: 'plan', values: { 'members.max': 10 } },
  { level: 'organization', values: { 'members.max': 50, 'guests.allowed': false } },
] as const;

settings.effective(layers); // { 'members.max': 10, 'guests.allowed': false }
settings.explain('members.max', layers); // { value: 10, source: 'plan' }
settings.problems('organization', { 'members.max': 20 }, layers.slice(0, 2));
// [{ key: 'members.max', reason: 'wider', limit: { value: 10, source: 'plan' } }]
LatticeChain.merge({ 'members.max': 50 }, { 'members.max': null }); // {}: null removes a value
```

- `effective(layers)` and `value(key, layers)`: the meet of the values each key's levels set, or its default. Values from other levels, or that the key's lattice does not accept, are ignored
- `explain(key, layers)`: the value and the layer that limits it (its `source`, else its level; `null` when the default holds), e.g. to show "limited by your plan" on a disabled option
- `problems(level, patch, above)`: why a change cannot be stored, against the layers above the level: `unknown` key, `level` may not set it, `type` (with the lattice's description as `expected`) or `wider` than the `limit`. `null` values are allowed: they remove a value
- `LatticeChain.merge(values, patch)`: a level's values after a change

### Map

#### [Merge](https://open-source.telperion.tr/js-utils/modules/_map_merge_.html)
Merges two maps

```typescript
import { merge } from "@telperion/js-utils/map";

const first = new Map();
first.set("a", 1);

const second = new Map();
second.set("b", 2);
merge(first, second); // [{key: "a", value: 1}, {key: "b", value: 2}]
```

#### [Keyed Map](https://open-source.telperion.tr/js-utils/map/keyed-map)
An immutable map whose keys compare by a key of their own, `toKey(key)`, instead of by identity: points, dates, tuples or records as keys, where two equal values are the same key though they are different objects. `set` and `delete` return a new map. It implements `ReadonlyMap`; iteration yields the keys as they were set, in insertion order.

```typescript
import { KeyedMap } from "@telperion/js-utils/map";

const days = KeyedMap.empty<Date, string>(date => date.toISOString().slice(0, 10));
const planned = days.set(new Date("2026-12-24"), "Dinner");

planned.get(new Date("2026-12-24T18:00Z")); // "Dinner": the same day, another Date
days.size; // 0: earlier versions never change
planned.set(new Date("2026-12-24"), "Dinner") === planned; // true: nothing changed
```

- `toKey` returns a primitive, compared by `SameValueZero` as in a `Map`; equal keys must give equal values
- `set` and `delete` copy every entry; for large maps that change one entry per event, use `ShardedMap`

#### [Sharded Map](https://open-source.telperion.tr/js-utils/map/sharded-map)
An immutable map for reducers that change one entry per event. `set` and `delete` return a new map that copies only the shard holding the key and the shard index, instead of every entry as `new Map(map).set(key, value)` does; unchanged shards are shared between versions. It implements `ReadonlyMap`, so read-only code takes it like a `Map`.

```typescript
import { ShardedMap } from "@telperion/js-utils/map";

const seats$ = joins$.pipe(
  scan((seats, { socketId, room }) => seats.set(socketId, room), ShardedMap.empty<string, string>()),
);

const map = ShardedMap.from([["a", 1]]);
map.set("b", 2).has("b"); // true
map.has("b"); // false: earlier versions never change
map.delete("missing") === map; // true, and so is map.set("a", 1) === map
new Map(map); // back to a Map
```

- Options: `shards` (default `ShardedMap.DEFAULT_SHARDS`, 64; about `√size` balances the shard copy and the index copy) and `hash` (default: FNV-1a of `String(key)`). Give object keys a hash of their identity, e.g. `{ hash: (user) => ShardedMap.fnv1a(user.id) }`; without one they all share a shard, which stays correct but copies every entry
- Keys compare by `SameValueZero`, as in a `Map`. Iteration yields every entry, grouped by shard rather than in insertion order

| Operation | Cost |
| --- | --- |
| `get`, `has` | one hash of the key, one `Map` lookup |
| `set`, `delete` | copies one shard (`size / shards` entries) and the shard index (`shards` slots) |
| `size` | constant |
| iteration, `forEach` | `size + shards` |

Micro-benchmark (Node 22, 64 shards, keys like `prj/room-123`; time for one `set` per key, each building on the previous version):

| Keys | `new Map(map).set()` inserts | `ShardedMap` inserts | `new Map(map).set()` updates | `ShardedMap` updates | `n` reads, `Map` / `ShardedMap` |
| --- | --- | --- | --- | --- | --- |
| 1,000 | 20 ms | 2.7 ms | 36 ms | 2.9 ms | 0.07 ms / 0.4 ms |
| 10,000 | 2.8 s | 66 ms | 6.9 s | 99 ms | 0.65 ms / 2.9 ms |
| 20,000 | 12.6 s | 238 ms | 32.6 s | 405 ms | 1.2 ms / 4.3 ms |

Reads pay for hashing the key; writes no longer grow with the whole map. In a signaling relay that kept rooms and seats this way, a 20,000-socket join storm went from 12.3 s to 0.4 s.

### Math

#### [Min-Max](https://open-source.telperion.tr/js-utils/modules/_math_min_max_.html)
Limits the value by specified range

```typescript
import { minMax } from "@telperion/js-utils/math";

const limitedValue = minMax(200, 300, Math.random() * 1000); // Outputs between 200-300
```

#### [Nice Ceil](https://open-source.telperion.tr/js-utils/math/nice-ceil)
Rounds a number up to the next "nice" value, `step × 10ⁿ` with steps 1, 2 and 5 by default, e.g. for the top of a chart axis. Fractions follow the same rule (`0.03` → `0.05`), so clamp the input when the axis should not go below a floor. `0` gives `0`; negative numbers and `NaN` give `NaN`, like the `Math` functions.

```typescript
import { niceCeil } from "@telperion/js-utils/math";

niceCeil(12);   // 20
niceCeil(101);  // 200
niceCeil(6000); // 10000
niceCeil(0.03); // 0.05

niceCeil(30, [1, 2.5, 5]);          // 50, custom steps
const axisMax = niceCeil(Math.max(...values, 1)); // never below 1
```

### Object

#### [Clone](https://open-source.telperion.tr/js-utils/modules/_object_clone_.html)
A function to deep clone anything (recursively)

```typescript
import { clone } from "@telperion/js-utils/object";

const object = {a: 1, b: {c: true, d: ["x", "y"]}};

const clonedObject = clone(object);
// {a: 1, b: {c: true, d: ["x", "y"]}}
// object.b.d === clonedObject.b.d // false
```

#### [Compact](https://open-source.telperion.tr/js-utils/modules/_object_compact_.html)
Removes `null` and `undefined` values and their keys from an object

```typescript
import { compact } from "@telperion/js-utils/object";

const a = {
 x: null,
 y: undefined,
 z: 20
};

compact(a); // {z: 20}
```

#### [Map](https://open-source.telperion.tr/js-utils/modules/_object_map_.html)
Maps the values of an object using a callback function

```typescript
import { map } from "@telperion/js-utils/object";

const obj = { a: 1, b: 2, c: 3 };

map(obj, value => value * 2); // { a: 2, b: 4, c: 6 }
```

#### [JSON Equal](https://open-source.telperion.tr/js-utils/object/json-equal)
Compares two JSON-compatible values structurally (key order ignored, array order kept). Not a general deep equality: `Date`, `Map` and `Set` are compared only by their own keys

```typescript
import { jsonEqual } from "@telperion/js-utils/object";

jsonEqual({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 }); // true
jsonEqual([1, 2], [2, 1]); // false
```

#### [Changed Properties](https://open-source.telperion.tr/js-utils/object/changed-properties)
Finds which of the given properties a patch really changes, as `[previous, next]` pairs, e.g. to skip no-op updates or to log what changed. `undefined` in the patch means "keep". Values compare with `jsonEqual`, so arrays and plain objects compare by content; as with `jsonEqual`, compare dates as strings or timestamps. The keys must exist on both the current values and the patch.

```typescript
import { changedProperties } from "@telperion/js-utils/object";

const task = { title: 'Write docs', tags: ['docs'], done: false };

changedProperties(task, { title: 'Write docs', tags: ['docs', 'urgent'], done: undefined }, ['title', 'tags', 'done']);
// { tags: [['docs'], ['docs', 'urgent']] }
```

The result is also a `PropertyChanges` (`[previous, next]` pairs by any key), so code with generic keys reads it without a cast, e.g. `Object.entries(changedProperties(current, patch, keys)).map(([key, [from, to]]) => ...)`.

#### [Changes To Patch](https://open-source.telperion.tr/js-utils/object/changes-to-patch)
Turns `[previous, next]` pairs, as `changedProperties` returns them, into a patch of the next values

```typescript
import { changedProperties, changesToPatch } from "@telperion/js-utils/object";

const changes = changedProperties(task, body, ['title', 'tags', 'done']);

await tasks.update(task.id, changesToPatch(changes)); // only the changed properties
```

#### [Deepest](https://open-source.telperion.tr/js-utils/modules/_object_deepest_.html)
Get deepest value in an object chain

```typescript
import { deepest } from "@telperion/js-utils/object";

const a = {x: null};
const b = {x: a};
const c = {x: b};

deepest(c, 'x'); // {x: null} (a)
```

### Predicate

Declarative yes/no questions about records, as JSON: rules `{ field, op, value }` combined in `all`, `any` and `not` groups. Store them, send them, validate them, test records against them, describe them in words or compile them to SQL (`PgPredicates` in `@telperion/node-utils/pg`). Field meanings, wording and which operators a field offers stay in the app; the library knows the structure and the operators.

```typescript
type Predicate<R> = R | { all: Predicate<R>[] } | { any: Predicate<R>[] } | { not: Predicate<R> };
// e.g. { any: [{ field: 'status', op: 'eq', value: 'done' }, { not: { field: 'tags', op: 'empty', value: true } }] }
```

#### [Predicates](https://open-source.telperion.tr/js-utils/predicate/predicates)
An engine made from a registry of operators: `test(predicate, record)`, and `check(input, policy?)`, which reads input of unknown origin and returns `{ predicate, problems }` instead of throwing (each problem has a `code`, a `path` such as `['all', 2, 'value']` and a `message`). `schema(policy?)` is the same check as a [Standard Schema](https://standardschema.dev) v1 validator (`StandardSchemaV1` from `@telperion/extra-ts-types`), for valibot, zod or ArkType based code.

```typescript
import { Predicates, type PredicateOperator } from "@telperion/js-utils/predicate";

type Task = { status: 'open' | 'done'; estimate: number; tags: string[] };

const tasks = new Predicates<Task>();

tasks.test({ all: [{ field: 'status', op: 'eq', value: 'open' }, { field: 'estimate', op: 'lte', value: 3 }] }, task);
// { field: 'estimate', op: 'in', value: 'x' } does not compile: `in` takes a list of numbers here

const { predicate, problems } = tasks.check(JSON.parse(body), {
  allows: field => ({ status: { ops: ['eq', 'in'] }, estimate: { ops: ['gte', 'lte'] } })[field],
  groups: ['all', 'any'],
  maxDepth: 1,
  maxRules: 50,
});

// Operators and emptiness of your own
const checked: PredicateOperator<boolean> = { test: (value, arg) => (value === true) === arg, arg: (arg): arg is boolean => typeof arg === 'boolean' };
const forms = new Predicates({ ops: { ...Predicates.CORE, checked }, empty: value => value === false || Predicates.empty(value) });
```

- Built-in operators (`Predicates.CORE`): `eq` / `ne` (JSON equality, `jsonEqual`; a missing value is `null`), `in` / `notIn` (a list argument; a list value matches when any item does; empty values are never in), `gt` / `gte` / `lt` / `lte` (both numbers or both strings, so ISO dates compare; never across types), `empty` (a boolean argument), `contains` / `startsWith` (strings, case-sensitive). `Predicates.REGEX` is opt-in: `{ ...Predicates.CORE, regex: Predicates.REGEX }`
- Options: `ops`; `resolve(record, field)`, how a field reaches a value (own keys by default, so `__proto__` never resolves; `Predicates.path('.')` follows nested objects and lists); `empty(value)`, which values count as empty (`null`, `undefined`, `''`, `[]` by default), shared by every operator
- Typed rules: with a record type, the argument type follows from the operator and the field's type (`PredicateRuleOf<T, Ops>`); augment `PredicateArgs<V>` to type an operator of your own by the value it reads
- Policy of `check`: `allows(field)` gives the operators a field takes and a stricter argument check (`true`, `false` or a message), or nothing for an unknown field; `groups`, `minDepth` / `maxDepth` (groups around each rule), `minRules` / `maxRules`. Arguments must be JSON, so a checked predicate survives `JSON.stringify`
- Static, for any predicate: `Predicates.fold(predicate, { all, any, not, rule })` folds it bottom up (words, SQL, …), `rules`, `fields`, and `map(predicate, rule => …)` to replace rules (e.g. rename fields)
- `PREDICATE_CONFORMANCE` (`@telperion/js-utils/predicate/conformance`): the cases every backend of the built-in operators must answer the same, run by this package and by `PgPredicates` against a real Postgres

### Promise

#### [Chain](https://open-source.telperion.tr/js-utils/modules/_promise_chain_.html)
Runs steps one after another, each receiving the previous step's value: a fold over sync and async steps. The first step receives `seed`; with no steps the result is `seed`. A rejection stops the chain. Without a seed, the steps run in order and the first one receives `null`.

```typescript
import { chain } from '@telperion/js-utils/promise';

const total = await chain([(n) => n + 1, async (n) => n * 2], 1); // 4

const lastResult = await chain([() => saveDraft(), () => publish()]);
```

#### [Concurrency Limit](https://open-source.telperion.tr/js-utils/promise/concurrency-limit)
Runs at most `n` tasks at a time; the rest wait in a queue and start in order as earlier ones settle. A dependency-free `p-limit`. A task that throws synchronously rejects its promise; values below `1` count as `1`, `Infinity` runs everything at once.

```typescript
import { concurrencyLimit } from "@telperion/js-utils/promise";

const limit = concurrencyLimit(4);

const files = await Promise.all(urls.map(url => limit(() => fetch(url).then(response => response.blob()))));

limit.active; // tasks running now
limit.pending; // tasks waiting for a slot
```

#### [Never](https://open-source.telperion.tr/js-utils/modules/_promise_never_.html)
A promise which never resolves

```typescript
import { never, NEVER } from '@telperion/js-utils/promise';

function foo(promise = never()) {
  promise.then(val => {
    ...
  });
}

// or

function foo(promise = NEVER) {
  promise.then(val => {
    ...
  });
}
```

#### [Retry](https://open-source.telperion.tr/js-utils/promise/retry)
Runs a promise-returning task again when it fails, waiting between attempts, as long as the error qualifies and retries are left. Rejects with the last error.

```typescript
import { retry } from "@telperion/js-utils/promise";
import { seconds } from "@telperion/js-utils/time";

// Retry only network failures, waiting 2 s, 4 s and 8 s
const session = await retry(() => refreshSession(), {
  count: 3, // retries after the first attempt (default 3)
  delay: attempt => seconds(2 ** attempt), // ms, or a function of the retry number (1, 2, 3…) and the error (default 0)
  when: error => error instanceof TypeError, // retry only when true (default: always)
});
```

#### [Revert](https://open-source.telperion.tr/js-utils/modules/_promise_revert_.html)
Exchanges resolve state with rejection of a promise

```typescript
import { revert } from "@telperion/js-utils/promise";

const errorPromise = Promise.reject(new Error('foo'));

revert(errorPromise)
 .then(err => {
   console.log("this will be logged", err);
 })
 .catch(res => {
   console.log("this won't be logged", res);
 });
```

#### [Timeout](https://open-source.telperion.tr/js-utils/modules/_promise_timeout_.html)
Returns a promise which resolves after specified time

```typescript
import { timeout } from "@telperion/js-utils/promise";

timeout(1000)
 .then(() => console.log("will be logged after a second"));
```

#### [Try Catch](https://open-source.telperion.tr/js-utils/modules/_promise_try_catch_.html)
Merges result and error in the same callback

The result is a discriminated union, `[error, null] | [null, result]`, so checking the error narrows the result. A promise that rejects with `null` or `undefined` gets a `NullishRejectionError` in the error slot, so a `null` error always means success.

```typescript
import { tryCatch } from "@telperion/js-utils/promise";

const [error, result] = await tryCatch(anAsyncCall());

if (error !== null) {
  // handle error
  return;
}

result; // narrowed to the resolved type

// With an error type that can't be falsy, a truthiness check narrows too
const [userError, user] = await tryCatch<User, Error>(getUser());

if (userError) throw userError;

user; // User

// With a default result, the result slot is always set
const [, settings] = await tryCatch(loadSettings(), DEFAULT_SETTINGS);
```

With the default `unknown` error type, use `error !== null`: TypeScript can't rule out a falsy error such as `0` or `''`, so `if (error)` doesn't narrow the result.

#### [Until Aborted](https://open-source.telperion.tr/js-utils/promise/until-aborted)
Waits for a promise unless a signal aborts first: `{ value }` when the promise resolves, `null` once aborted, a rejection when the promise rejects. The promise keeps running, so clean up a late result yourself.

```typescript
import { untilAborted } from "@telperion/js-utils/promise";

const opened = await untilAborted(navigator.mediaDevices.getUserMedia({ video: true }), signal);

if (!opened) return; // aborted while the permission prompt was open
```

#### [Try One By One](https://open-source.telperion.tr/js-utils/modules/_promise_try_one_by_one_.html)
Tries a set of promises one by one with given order. Breaks the call when a promise resolved. Otherwise keeps trying incoming promises until the list is finished.

```typescript
import { tryOneByOne } from "@telperion/js-utils/promise";

async function fooFunction() {
  const foo = await tryOneByOne([
    () => someCall(),
    (err) => anotherCall(),
    (err) => fooPromise()
  ]);

  // do stuff
}
```

### Rank

Fractional ranks for user-defined order (e.g. dragging cards in a list): strings that sort in the wanted order, where a new rank always fits between two others, so moving an item rewrites only that item. Ranks are base-62 digits (`0-9A-Za-z`) that never end in `0`, after the fractional part of rocicorp's [`fractional-indexing`](https://github.com/rocicorp/fractional-indexing).

Ranks compare with plain `<` and `Array.prototype.sort()` (UTF-16 code units), not `localeCompare`. In SQL, sort them with a byte-order collation, e.g. `ORDER BY rank COLLATE "C"` in PostgreSQL.

#### [Rank Between](https://open-source.telperion.tr/js-utils/rank/rank-between)
Creates a rank between two others (`null`: open end). Throws when a rank is malformed or the first is not below the second.

```typescript
import { rankBetween } from "@telperion/js-utils/rank";

rankBetween(null, null); // 'V', the first item of an empty list
rankBetween('V', null); // 'l', after the last item
rankBetween('V', 'W'); // 'VV', between two items
```

#### [Ranks After](https://open-source.telperion.tr/js-utils/rank/ranks-after)
Creates `count` ascending ranks after a rank (`null`: from the start), e.g. to append several items at once

```typescript
import { ranksAfter } from "@telperion/js-utils/rank";

ranksAfter(null, 3); // ['V', 'l', 't']
```

#### [Is Rank](https://open-source.telperion.tr/js-utils/rank/is-rank)
Whether a string is a well-formed rank, e.g. to validate ranks from a request

```typescript
import { isRank } from "@telperion/js-utils/rank";

isRank('a0V'); // true
isRank('V0'); // false
```

### String

#### [Escape HTML](https://open-source.telperion.tr/js-utils/string/escape-html)
Escapes `&`, `<`, `>`, `"` and `'`, so a value can be put into server-rendered HTML as text content or as a **quoted** attribute value. Every `&` is escaped, so `&amp;` becomes `&amp;amp;`: escape raw values once, where they enter the HTML.

It is not enough for unquoted attribute values, URLs (a `javascript:` URL in `href` contains nothing to escape, so check the scheme, e.g. with `safeRelativePath`), or `<script>`/`<style>` content and `on*` attributes, which are parsed as JS or CSS.

```typescript
import { escapeHtml } from "@telperion/js-utils/string";

escapeHtml('<b>"Tom" & \'Jerry\'</b>'); // '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;'

const page = `<p title="${escapeHtml(title)}">${escapeHtml(message)}</p>`;
```

#### [Format Bytes](https://open-source.telperion.tr/js-utils/string/format-bytes)
Formats a byte count with decimal (SI, 1000-based) units, `B` up to `PB`, in the reader's locale with `Intl.NumberFormat`. The unit is picked after rounding (`999 950` is `1 MB`, not `1,000 kB`), negative counts keep their sign, and `NaN` or infinite values throw a `RangeError`. Binary units (KiB, MiB) are not offered, as Intl has none.

```typescript
import { formatBytes } from "@telperion/js-utils/string";

formatBytes(512);       // '512 B'
formatBytes(1500);      // '1.5 kB'
formatBytes(3_420_000); // '3.4 MB'

formatBytes(3_456_789, { maximumFractionDigits: 2 }); // '3.46 MB'
formatBytes(1500, { locale: 'de-DE' });               // '1,5 kB'
```

#### [Format Money](https://open-source.telperion.tr/js-utils/string/format-money)
Formats an amount in a currency's minor unit (cents for `EUR`), as payment providers and databases keep money, in the reader's locale with `Intl.NumberFormat`. The currency's own number of decimals divides the amount, so `JPY` has none and `KWD` has three; `currencyDigits(currency)` gives that number, and the `digits` option overrides it (e.g. when a payment provider counts a currency differently). `NaN` or infinite amounts throw a `RangeError`.

```typescript
import { currencyDigits, formatMoney } from "@telperion/js-utils/string";

formatMoney(1900, 'EUR');                      // '€19.00'
formatMoney(500, 'JPY');                       // '¥500'
formatMoney(1900, 'EUR', { locale: 'de-DE' }); // '19,00 €'
formatMoney(1900, 'EUR', { currencyDisplay: 'code' }); // 'EUR 19.00'

currencyDigits('JPY'); // 0
```

In Angular templates, the `money` pipe of `@telperion/ng-pack/common` formats with it: `{{ price.amount | money: price.currency }}`.

#### [Limit](https://open-source.telperion.tr/js-utils/modules/_string_limit_.html)
Limits the string to `n` character

```typescript
import { limit } from "@telperion/js-utils/string";

const str = 'foobarbaz';

limit(str, 3); // 'foo'
```

#### [Safe File Name](https://open-source.telperion.tr/js-utils/string/safe-file-name)
Makes a file name every system takes from a name that came from elsewhere: another device, an upload, a title. Folder separators, the characters Windows refuses and control characters become `_`; invisible marks that change the direction of text (they can make `.exe` look like `.jpg`) and the dots and spaces around the name are removed; a name Windows keeps for a device (`CON`, `nul.txt`) gets a `_` in front. A name longer than `maxBytes` (UTF-8, 240 by default) is shortened before its extension, never inside a character. The result is the same on every system. It cleans one name and does not check a path: join the result to a folder you chose yourself.

```typescript
import { safeFileName } from "@telperion/js-utils/string";

safeFileName('Q3: plan/draft.pdf');            // 'Q3_ plan_draft.pdf'
safeFileName('../../etc/passwd');              // '_.._etc_passwd'
safeFileName('con.txt');                       // '_con.txt'
safeFileName('...');                           // 'file'
safeFileName('', { fallback: 'untitled' });    // 'untitled'
safeFileName('holiday.jpeg', { maxBytes: 9 }); // 'holi.jpeg'
```

#### [Slugify](https://open-source.telperion.tr/js-utils/string/slugify)
Makes the part of an address that names something, from its name: lower-case letters `a` to `z`, digits, and single hyphens between them. Accents are dropped, also from letters Unicode has no plain form for (`ı`, `ß`, `ø`, `æ`, `ł`, …), and the result does not depend on the runtime's locale. Everything else, other scripts included, separates words, so the slug may be empty: have a fallback (`slugify(name) || 'project'`). `limit` is the most characters it has; it never ends in a hyphen.

```typescript
import { slugify } from "@telperion/js-utils/string";

slugify('Çınaraltı Kahvesi');                // 'cinaralti-kahvesi'
slugify('Çınaraltı Kahvesi', { limit: 10 }); // 'cinaralti'
slugify('Straße & Smørrebrød');              // 'strasse-smorrebrod'
```

### Time

Time utility functions for converting time units to milliseconds. These are particularly useful for setTimeout, setInterval, and Date operations.

#### [Seconds](https://open-source.telperion.tr/js-utils/modules/_time_seconds_.html)
Converts seconds to milliseconds

```typescript
import { seconds } from "@telperion/js-utils/time";

setTimeout(() => console.log('5 seconds later'), seconds(5));
```

#### [Minutes](https://open-source.telperion.tr/js-utils/modules/_time_minutes_.html)
Converts minutes to milliseconds

```typescript
import { minutes } from "@telperion/js-utils/time";

setTimeout(() => console.log('2 minutes later'), minutes(2));
```

#### [Hours](https://open-source.telperion.tr/js-utils/modules/_time_hours_.html)
Converts hours to milliseconds

```typescript
import { hours } from "@telperion/js-utils/time";

const sessionDuration = hours(2); // 7200000 ms
```

#### [Days](https://open-source.telperion.tr/js-utils/modules/_time_days_.html)
Converts days to milliseconds

```typescript
import { days } from "@telperion/js-utils/time";

const expiryDate = Date.now() + days(7); // 7 days from now
```

#### [Weeks](https://open-source.telperion.tr/js-utils/modules/_time_weeks_.html)
Converts weeks to milliseconds

```typescript
import { weeks } from "@telperion/js-utils/time";

const trialPeriod = weeks(2); // 2 weeks in milliseconds
```

#### [Months](https://open-source.telperion.tr/js-utils/modules/_time_months_.html)
Converts months to milliseconds (assumes 30 days per month)

```typescript
import { months } from "@telperion/js-utils/time";

const subscriptionPeriod = months(3); // ~3 months in milliseconds
```

#### [Years](https://open-source.telperion.tr/js-utils/modules/_time_years_.html)
Converts years to milliseconds (assumes 365 days per year)

```typescript
import { years } from "@telperion/js-utils/time";

const licenseExpiry = Date.now() + years(1); // ~1 year from now
```

#### [Add Months](https://open-source.telperion.tr/js-utils/time/add-months)
Moves a date by whole calendar months in UTC, keeping the time of day. When the target month is shorter, the day clamps to its last day instead of rolling over into the next month. Returns a new `Date`; negative values move backwards, fractions are truncated.

```typescript
import { addMonths } from "@telperion/js-utils/time";

addMonths(new Date('2025-01-31T09:30:00Z'), 1); // 2025-02-28T09:30:00Z
addMonths(new Date('2025-01-31T09:30:00Z'), 2); // 2025-03-31T09:30:00Z
```

#### [Add Years](https://open-source.telperion.tr/js-utils/time/add-years)
Moves a date by whole calendar years in UTC, keeping the time of day; unlike `Date.now() + years(n)` it does not add 365-day blocks. 29 February becomes 28 February in a common year (not 1 March). Returns a new `Date`; negative values move backwards, fractions are truncated.

```typescript
import { addYears } from "@telperion/js-utils/time";

addYears(new Date('2025-06-15T12:00:00Z'), 3); // 2028-06-15T12:00:00Z
addYears(new Date('2024-02-29T12:00:00Z'), 1); // 2025-02-28T12:00:00Z
addYears(new Date('2024-02-29T12:00:00Z'), 4); // 2028-02-29T12:00:00Z
```

#### [Parse Duration](https://open-source.telperion.tr/js-utils/time/parse-duration)
Parses a `<number><unit>` string into milliseconds. Units: `ms`, `s`, `m`, `h`, `d`, `w`. The amount must be a non-negative whole number (write `90m`, not `1.5h`); whitespace around the value is ignored. Throws on anything else.

```typescript
import { parseDuration } from "@telperion/js-utils/time";

parseDuration('15m'); // 900000
parseDuration('30d'); // 2592000000
parseDuration('1.5h'); // throws: Invalid duration "1.5h", expected a whole number followed by ms, s, m, h, d or w (e.g. 15m or 30d)
```

#### [Format Duration](https://open-source.telperion.tr/js-utils/time/format-duration)
Formats milliseconds for people, the counterpart of `parseDuration`: days, hours, minutes and seconds, the largest first, at most two by default (`units`), zero ones left out. `format` is `'short'` (default, the same in every locale), `'long'` (the `locale`'s words and digits) or `'clock'` (hours go on past 24, `units` does not apply).

Rounds to the nearest value of the smallest unit shown and carries over, so 59.6 seconds is `1m`, never `60s`; `rounding: 'down'` suits time that has passed, `'up'` time that is left. A negative duration gets a minus sign in front; `NaN` and infinite values throw a `RangeError`. To show a duration in a page, live or not, see `<tp-duration>` in `@telperion/elements/duration`.

```typescript
import { formatDuration } from "@telperion/js-utils/time";

formatDuration(200_000); // '3m 20s'
formatDuration(3_845_000); // '1h 4m'
formatDuration(3_845_000, { units: 3 }); // '1h 4m 5s'
formatDuration(200_000, { format: 'long', locale: 'tr' }); // '3 dakika 20 saniye'
formatDuration(3_725_000, { format: 'clock' }); // '1:02:05'
formatDuration(59_600, { rounding: 'down' }); // '59s'
```

#### [Exponential Backoff](https://open-source.telperion.tr/js-utils/time/exponential-backoff)
Creates a retry delay function: `min(max, initial × factor^(attempt − 1))` milliseconds, with optional full jitter (`jitter: 'full'`, default `'none'`). It takes the attempt number first (`1` for the first retry; lower values wait as long as the first), so it plugs into js-utils `retry`, the `delay` of `@telperion/sse` and RxJS `retry`.

```typescript
import { retry } from "@telperion/js-utils/promise";
import { exponentialBackoff, seconds } from "@telperion/js-utils/time";

const backoff = exponentialBackoff({ initial: seconds(1), max: seconds(10) }); // 1 s, 2 s, 4 s, 8 s, 10 s…

await retry(() => fetch(url), { count: 5, delay: backoff });

// RxJS
source$.pipe(retry({ delay: (_error, attempt) => timer(backoff(attempt)), resetOnSuccess: true }));
```

#### [Local Date Time Input](https://open-source.telperion.tr/js-utils/time/local-date-time-input)
Converts between instants and the values of an `<input type="datetime-local">`, which have no time zone. `toLocalDateTimeInput` shows a `Date`, an ISO timestamp or epoch milliseconds as `'YYYY-MM-DDTHH:mm'` in the runtime's time zone (`''` for nothing or an invalid date); `fromLocalDateTimeInput` reads such a value (seconds and milliseconds optional) back as a `Date`, or `null` for an empty or malformed value. Both take an optional IANA `timeZone`. Times a daylight saving change skips or repeats read as the `Date` constructor reads them: a skipped time moves forward by the gap, a repeated one is its first occurrence.

```typescript
import { fromLocalDateTimeInput, toLocalDateTimeInput } from "@telperion/js-utils/time";

toLocalDateTimeInput('2026-12-10T09:45:00.000Z', { timeZone: 'Europe/Istanbul' }); // '2026-12-10T12:45'
toLocalDateTimeInput(null); // ''

fromLocalDateTimeInput('2026-12-10T12:45', { timeZone: 'Europe/Istanbul' }); // 2026-12-10T09:45:00.000Z
fromLocalDateTimeInput(form.value.startsAt)?.toISOString() ?? null; // in the browser's time zone
```

#### [Weekday Names](https://open-source.telperion.tr/js-utils/time/weekday-names)
The names of the seven days of the week in a language, from Monday on or from `firstDay` (`1` for Monday to `7` for Sunday, as in `Intl.Locale`). `width` is `'long'` (default), `'short'` or `'narrow'`. The names are the same in every time zone.

```typescript
import { weekdayNames } from "@telperion/js-utils/time";

weekdayNames('en'); // ['Monday', 'Tuesday', …, 'Sunday']
weekdayNames('tr', { width: 'short' }); // ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
weekdayNames('en', { width: 'short', firstDay: 7 }); // ['Sun', 'Mon', …, 'Sat']
```

### URL

#### [Safe Relative Path](https://open-source.telperion.tr/js-utils/url/safe-relative-path)
Guards against open redirects: keeps a value only when it is a same-origin path starting with a single `/`, else returns the fallback. Rejects protocol-relative and absolute URLs, backslashes, control characters (`/	/evil.com`) and their percent-encoded forms (`/%2F%2Fevil.com`, `/%5Cevil.com`, checked through up to 3 rounds of decoding).

```typescript
import { safeRelativePath } from "@telperion/js-utils/url";

safeRelativePath('/settings?tab=profile'); // '/settings?tab=profile'
safeRelativePath('//evil.com'); // '/'
safeRelativePath('/%2F%2Fevil.com'); // '/'
safeRelativePath(query.next, { fallback: '/home', maxLength: 512 }); // defaults: fallback '/', maxLength 2048
```

#### [Without Trailing Slash](https://open-source.telperion.tr/js-utils/url/without-trailing-slash)
Removes all trailing slashes from a URL or path

```typescript
import { withoutTrailingSlash } from "@telperion/js-utils/url";

withoutTrailingSlash('https://api.example.com/'); // 'https://api.example.com'
withoutTrailingSlash('/docs///'); // '/docs'
```

#### [With Subdomain](https://open-source.telperion.tr/js-utils/url/with-subdomain)
Puts a label in front of a URL's host and removes the trailing slash parsing adds; without a label (`null`, `undefined`, `''`) the URL stays as it is, so the instance and its tenants share one code path.

```typescript
import { withSubdomain } from "@telperion/js-utils/url";

withSubdomain('https://example.com', 'acme'); // 'https://acme.example.com'
withSubdomain('https://example.com/auth/callback', 'acme'); // 'https://acme.example.com/auth/callback'
withSubdomain('https://example.com/', null); // 'https://example.com/'
```

#### [Subdomain Of](https://open-source.telperion.tr/js-utils/url/subdomain-of)
The inverse of `withSubdomain`: the label of a host under a base domain, `null` for the base domain itself, `undefined` for any other host (another domain, nested subdomains, an invalid DNS label). Case-insensitive.

```typescript
import { subdomainOf } from "@telperion/js-utils/url";

subdomainOf('acme.example.com', 'example.com'); // 'acme'
subdomainOf('example.com', 'example.com'); // null
subdomainOf('a.b.example.com', 'example.com'); // undefined
```

### Etc.

#### [Arrayize](https://open-source.telperion.tr/js-utils/modules/_arrayize_.html)
Encapsulates a non array value with an array that contains it unless the value is already an array

```typescript
import { arrayize } from "@telperion/js-utils";

const foo = 'foo';
const bar = ['bar'];
const fooArr = arrayize(foo); // ['foo'];
const barArr = arrayize(bar); // ['bar'];
```

#### [Compact](https://open-source.telperion.tr/js-utils/modules/_compact_.html)
Filters falsy values of the given array
Removes `null` and `undefined` values and their keys from an object

```typescript
import { compact } from "@telperion/js-utils";

const arr = [undefined, "", false, 0, 1, "1"];
const compacted = compact(arr); // [1, "1"];

const object = {
 x: null,
 y: undefined,
 z: 20
};

const compacted = compact(object); // {z: 20}
```

#### [Cond](https://open-source.telperion.tr/js-utils/cond)
Picks a result from `[when, then]` pairs, like Lisp's `cond`: the first pair whose `when` is truthy gives its `then`. A flat replacement for nested ternaries.

- `when` and `then` are each a value or a function; a function is always called, anything else is used as it is.
- Functions are lazy: a later pair runs only when the earlier ones did not match, so it may rely on what they ruled out.
- Every value is a valid result, `false`, `null`, `0` and `''` included. To return a function, wrap it: `[when, () => fn]`.
- No match gives `undefined`. A last pair `[true, value]` is the default and drops `undefined` from the result type.

```typescript
import { cond } from "@telperion/js-utils";

const problem = cond(
  [error !== null, () => describeError(error)],
  [!command, () => `Unknown command: ${name ?? '(none)'}`],
  [!email || rest.length > 0, 'Give one email address.'],
  [() => !!command?.confirm && !parsed?.values.yes, () => `${name} cannot be undone: add --yes to go ahead.`],
  [true, null],
); // string | null
```

A function given as `then` is called, never returned. To get the function itself, wrap it once more:

```typescript
cond([bar, console.log]);       // calls console.log() and gives undefined: void | undefined
cond([bar, () => console.log]); // gives console.log

const action = cond([foo, () => getUsers], [bar, () => () => getUsers(page)]);
action?.(); // runs later
```

The types catch the unwrapped form: its result is the function's return type, so calling it does not compile.

#### [Is Falsy](https://open-source.telperion.tr/js-utils/modules/_is_falsy_.html)
Returns whether the entered value is falsy

```typescript
import { isFalsy } from "@telperion/js-utils";

isFalsy(undefined); // true
isFalsy(true); // false
```

`Falsy` is the type of the falsy values TypeScript can tell apart: `null | undefined | false | 0 | -0 | 0n | ''` (`NaN` is a `number`).

#### [Is Truthy](https://open-source.telperion.tr/js-utils/modules/_is_truthy_.html)
Returns whether the entered value is truthy

```typescript
import { isTruthy } from "@telperion/js-utils";

isTruthy(undefined); // false
isTruthy(true); // true
```

`Truthy<T>` is `T` without its falsy members, e.g. `Truthy<MediaStreamTrack | null>` is `MediaStreamTrack` (`Truthy<string>` stays `string`). `isTruthy` itself is not a type guard, since the `false` branch of a `string` would narrow to `never`; `compact` filters an array with the narrowed type.

#### [Limit](https://open-source.telperion.tr/js-utils/modules/_limit_.html)
Limits the string or array to `n` character

```typescript
import { limit } from "@telperion/js-utils";

const str = 'foobarbaz';
const array = ["a", "b", "c", "d", "e", "f"];

limit(str, 3); // 'foo'
limit(array, 3); // ["a", "b", "c"]
```

#### [Open Promise](https://open-source.telperion.tr/js-utils/modules/_open-promise_.html)
A promise constructor to resolve or reject from outside

```typescript
import { OpenPromise } from "@telperion/js-utils";

const aPromiseWillBeResolvedLater = new OpenPromise();

aPromiseWillBeResolvedLater.then(val => console.log(val));

aPromiseWillBeResolvedLater.resolve({x: 1});
// logs `{x: 1}`
```

#### [Smart Map](https://open-source.telperion.tr/js-utils/modules/_smart_map_.html)
Like WeakMap but can also store values using primitive keys

See: [WeakMap](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakMap)

```typescript
import { SmartMap } from "@telperion/js-utils";

const aMap = new SmartMap();

aMap.set("foo", "foo");
aMap.set(1, "thales rocks");
console.log(aMap.size) // 2

aMap.set({}, "thales rocks again");
console.log(aMap.size) // 2

const anObject = {};
aMap.set(anObject, "thales rocks again and again");
console.log(aMap.size) // 3
console.log(aMap.get(anObject)) // "thales rocks again and again"
```

#### [Unique Id](https://open-source.telperion.tr/js-utils/modules/_unique-id_.html)
Starts a new counter for every unique prefix and if a prefix is given, returns the id by prefixing it, otherwise returns the id as number

```typescript
import { uniqueId } from "@telperion/js-utils";

uniqueId(); // 0
uniqueId(); // 1
uniqueId("some-str"); // "some-str-0";
uniqueId("some-str"); // "some-str-1";
uniqueId(); // 3
```

## Static/Prototype Methods

You may use any of these methods by adding them to the constructors or prototypes to native objects in main file.

Prototype Example:

```typescript
// main.ts
import "@telperion/js-utils/array/proto/compact";

// somewhere else
const arr = [undefined, "", false, 0, 1, "1", null];
const compacted = arr.compact(); // [1, "1"];

```

Static Example:

```typescript
// main.ts
import "@telperion/js-utils/promise/static/timeout";

// somewhere else
Promise.timeout(1000)
 .then(() => console.log("will be logged after a second"));
```

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](./LICENSE)
