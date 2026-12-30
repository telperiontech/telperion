/**
 * @telperion/elements
 * A collection of custom web components built with Lit Elements
 */

// Router components
export * from './router';

// Drag & drop components
export * from './drag-drop';

// Details-set components
export * from './details-set';

// Popover components
export * from './popover';

// Menu components
export * from './menu';

// Select components
export * from './select';

// Fan: a single select that spreads its options out around the selected one
export * from './fan';

// Range slider
export * from './range';

// Button components
export * from './button';

// Portal components
export * from './portal';

// Dialog components
export * from './dialog';

// Copy-to-clipboard button
export * from './copy';

// Live region for screen reader announcements
export * from './announcer';

// Date components
export * from './date';

// Amounts of time: fixed, counting up or counting down
export * from './duration';

// `<tp-code>` is intentionally NOT re-exported here: its bundled loader pulls in
// every Shiki grammar via `import()`, which the self-contained root IIFE would
// inline (~8 MB). Import it from `@telperion/elements/code` (bundlers, every
// grammar a lazy chunk), `@telperion/elements/code/core` (bundlers, only the
// grammars the app registers) or load `iife/code/cdn.js` (script tag, grammars
// from the CDN).
//
// `<tp-mermaid>` is left out for the same reason: Mermaid is large. Import it
// from `@telperion/elements/mermaid` or load `iife/mermaid/cdn.js`.
//
// `<tp-qr>` is left out too: the all-in-one IIFE would inline its lazily
// loaded `qrcode` encoder. Import it from `@telperion/elements/qr` or load
// `iife/qr/index.js`.

