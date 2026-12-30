# @telperion/action

**Moved to [`@telperion/app-kit/action`](../app-kit/src/action/README.md).** An action is work that can be started from several places, with one rule for overlapping starts and a state anyone can follow.

This package only re-exports the new one, so both names give the same functions and classes. It gets no new features.

## Moving over

```bash
npm install @telperion/app-kit
npm uninstall @telperion/action
```

Then replace the import path; nothing else changes:

```diff
-import { action } from '@telperion/action';
+import { action } from '@telperion/app-kit/action';
```
