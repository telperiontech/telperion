# @telperion/session

**Moved to [`@telperion/app-kit/session`](../app-kit/src/session/README.md).** The session of an app: whether there is one, whose it is, why it ended, and one renewal for everybody who needs it.

This package only re-exports the new one, so both names give the same functions and classes. It gets no new features.

## Moving over

```bash
npm install @telperion/app-kit
npm uninstall @telperion/session
```

Then replace the import path; nothing else changes:

```diff
-import { createSession } from '@telperion/session';
-import { sessionFetch } from '@telperion/session/http';
+import { createSession } from '@telperion/app-kit/session';
+import { sessionFetch } from '@telperion/app-kit/session/http';
```
