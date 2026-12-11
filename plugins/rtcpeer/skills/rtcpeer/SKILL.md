---
name: rtcpeer
description: How to integrate @rtcpeer/sdk (rtcpeer), the commercial RxJS WebRTC SDK, correctly. Use whenever a project uses or wants @rtcpeer/sdk, @rtcpeer/sdk/relay or @rtcpeer/sdk/isv, or the user asks to add a video or audio call, screen sharing, peer-to-peer data channels, chat or file transfer with rtcpeer, in the browser (Angular, React, Vue, Svelte, plain TypeScript), with SSR (Next.js, Nuxt, Angular SSR), in a browser extension, an Electron or Capacitor app, in Node.js, Bun, Deno or React Native. Covers the private registry, license key, identity keys and end-to-end encryption, ICE/TURN servers, signaling (own transport or the hosted relay with backend-signed tickets), framework recipes, group calls and server-side peers.
---

# rtcpeer (`@rtcpeer/sdk`)

rtcpeer is a framework-agnostic WebRTC SDK with an RxJS API. One `RtcPeer` is one end-to-end
authenticated peer-to-peer connection with named media (stream channels), data channels and
transfer channels. The application provides the signaling transport, the ICE servers, the license
and the identity keys.

This skill tells you where the truth is and how to work. It holds no API details of its own: read
them from the sources below, which always match the SDK.

## 1. Read the sources first

Before writing or changing rtcpeer code, read:

1. **The installed guide, when the package is installed:** `node_modules/@rtcpeer/sdk/AGENT_GUIDE.md`
   (rules, a complete peer, common mistakes, error codes), then `README.md` and the type
   declarations (`dist/*.d.ts`, TSDoc on every public member) in the same folder. They match the
   installed version, so they win over everything else. The shipped JavaScript is minified: do not
   read it.
2. **The live documentation, as Markdown**, for the topic at hand (table below). Fetch the `.md`
   URL, not the HTML page. When the package is not installed yet, the full guide holds
   `AGENT_GUIDE.md` and `README.md` too:
   https://rtcpeer.telperion.tr/llms-full.txt (about 150 KB: prefer single pages when you know the
   topic). The index of all pages is https://rtcpeer.telperion.tr/llms.txt.

| Task | Read |
| --- | --- |
| What rtcpeer is, the API at a glance | https://rtcpeer.telperion.tr/docs.md |
| First working call, step by step | https://rtcpeer.telperion.tr/docs/quickstart.md |
| License key, domains, extension and app IDs, CI, ISV licensing | https://rtcpeer.telperion.tr/docs/license.md |
| Identity keys, `e2ee`, safety numbers | https://rtcpeer.telperion.tr/docs/encryption.md |
| Signaling: hosted relay, tickets, own transport | https://rtcpeer.telperion.tr/docs/signaling.md |
| Camera, microphone, screen sharing | https://rtcpeer.telperion.tr/docs/media.md |
| Chat, presence, binary messages | https://rtcpeer.telperion.tr/docs/data.md |
| Files and large content: transfer, progress, resume | https://rtcpeer.telperion.tr/docs/transfer.md |
| States, reconnects, hanging up | https://rtcpeer.telperion.tr/docs/connection.md |
| Error codes and what to do | https://rtcpeer.telperion.tr/docs/errors.md |
| Call quality, stats, monitoring | https://rtcpeer.telperion.tr/docs/stats.md |
| Node.js, Bun, Deno, SSR, React Native | https://rtcpeer.telperion.tr/docs/environments.md |
| Angular, React, Vue | https://rtcpeer.telperion.tr/docs/frameworks.md |
| STUN, TURN, short-lived credentials | https://rtcpeer.telperion.tr/docs/networking.md |
| Recipe: 1:1 video call with chat | https://rtcpeer.telperion.tr/docs/recipes/video-call.md |
| Recipe: server-side peer (bots, tests) | https://rtcpeer.telperion.tr/docs/recipes/server-peer.md |
| Recipe: group calls (mesh) | https://rtcpeer.telperion.tr/docs/recipes/group-calls.md |
| What servers can and cannot see | https://rtcpeer.telperion.tr/docs/security.md |
| rtcpeer compared to other options | https://rtcpeer.telperion.tr/docs/comparison.md |
| Supported browsers and runtimes, versioning | https://rtcpeer.telperion.tr/docs/support.md |
| Every export and option | https://rtcpeer.telperion.tr/docs/api.md |

## 2. Rules that must hold

These are the headings of "Rules that must hold" in `AGENT_GUIDE.md`. Read the guide for what each
one means; check every one against the code you write.

<!-- verbatim:start (checked against llms-full.txt by plugins/rtcpeer-check) -->
1. **Exactly one initiator.**
2. **Signaling is yours and must be reliable, ordered and replaying.**
3. **`e2ee` is required.**
4. **`license` is required.**
5. **Same names and options on both sides.**
6. **Do not touch the underlying `RTCPeerConnection`.**
7. **Always subscribe to `errors$`.**
8. **Close what you create.**
9. **A closed or failed peer is finished.**
<!-- verbatim:end -->

Also read "Common mistakes" in the guide before you finish, and write reactive code: derive from
the peer's observables (`state$`, `remoteTrack$`, `messages$`, …) instead of polling promise
getters or copying state into flags.

## 3. Setup

Do each step in the user's project; ask the user for what only they have.

- **Registry.** The package comes from the rtcpeer registry, not npmjs.org. Route only the
  `@rtcpeer` scope there in the project's `.npmrc`:

  <!-- verbatim:start -->
  ```ini
  @rtcpeer:registry=https://npm.rtcpeer.telperion.tr/
  //npm.rtcpeer.telperion.tr/:_authToken=${RTCPEER_REGISTRY_TOKEN}
  ```
  <!-- verbatim:end -->

  Then install `@rtcpeer/sdk` and `rxjs` (7, a peer dependency) with the project's package manager.
- **License.** A JWT from the project's dashboard, read from configuration (for example an
  environment variable of the build). It is signed and bound to the project's domains, browser extension IDs and Capacitor/Electron app
  IDs, not a secret. Inside an app there is no `localhost` exemption: the app ID must be in the
  license (Capacitor needs `@capacitor/app`; Electron exposes `rtcpeerApp.id` from its preload
  script). Unpacked Chromium extensions always pass. In CI it is
  fetched with a project API token: see the license page.
- **Identity keys (`e2ee`).** The app creates a key pair per user (or per session for guests),
  stores it, publishes the public half through its own backend and passes the remote's expected
  key. rtcpeer never stores or distributes keys. `e2ee: false` only when the user explicitly opts
  out, and then on both sides.
- **ICE servers.** STUN alone is for trying things out; real networks need TURN. Use an
  `Observable` of server lists for short-lived TURN credentials (networking page).
- **Signaling.** Ask which one the user wants, unless the project already decides it:
  - **Hosted relay** (included in the subscription, simplest): `connectRelay` from
    `@rtcpeer/sdk/relay` in the client, and a backend endpoint that checks the user may join and
    signs a ticket with `RelayTicket.sign`. The relay secret (`rtcprs_…`) lives only on the
    backend. For a first test without a backend, the dashboard issues test tickets.
  - **Own transport** (an existing WebSocket, Socket.IO, Firebase, …): it must be reliable,
    ordered and replay signals sent before the peer was created, and stay open for the whole
    call. The signaling page has the contract and a WebSocket example.

**Secrets.** The registry token, the relay secret and project API tokens are secrets: never write
their values into a file, command line, code or message. Refer to environment variables
(`RTCPEER_REGISTRY_TOKEN`, `RTCPEER_RELAY_SECRET`, …) and let the user put the values in place. Never
ship the relay secret to a browser.

## 4. Recipes per environment

Take the code from the page, then adapt it to the project. Do not copy it from memory.

| Environment | Read | Watch out for |
| --- | --- | --- |
| React | frameworks page, "React" | Create the peer from a user action (a Join click), not in a mount effect: Strict Mode runs effects twice and the extra `close()` sends `bye`. Close it in the effect cleanup; bind observables with a small `useObservable` hook. |
| Angular | frameworks page, "Angular" | Provide the peer on the call route and close it in `DestroyRef.onDestroy`; read observables with `toSignal`. |
| Vue | frameworks page, "Vue" | A `useObservable` composable with `shallowRef`; `onScopeDispose` unsubscribes and closes. |
| SSR (Next.js, Nuxt, Angular SSR, SvelteKit) | environments page, "Server-side rendering" | Importing is safe; construct peers only in the browser. |
| Node.js, Bun, Deno | environments page, "Node.js", and the server-side peer recipe | Pass `rtcPeerConnection` from `@roamhq/wrtc`. |
| React Native | environments page, "React Native" | Pass `rtcPeerConnection` from `react-native-webrtc`. |
| Group calls | group calls recipe | One `RtcPeer` per other participant; initiator decided per pair. |
| Call that survives navigation | frameworks page, "Where to keep the peer" | Keep the peer in an app-level service or store. |

## 5. Before you hand over

- Walk through the rules in section 2 and the guide's "Common mistakes" table against the code.
- Name what the user still has to provide: the license, `RTCPEER_REGISTRY_TOKEN`, the relay secret or
  their own signaling, TURN servers, where public keys are published.
- Suggest adding this line to the project's `AGENTS.md` / `CLAUDE.md`, so every assistant reads
  the installed guide first:

  <!-- verbatim:start -->
  ```md
  Before writing code with @rtcpeer/sdk, read node_modules/@rtcpeer/sdk/AGENT_GUIDE.md.
  ```
  <!-- verbatim:end -->
