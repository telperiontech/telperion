/** The inline markdown `Inline` renders: `code`, **bold** / __bold__ and [links](url); everything else is plain text */
export const INLINE_TOKEN = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\([^)\s]+\))/g;

/** A link token's label and URL */
export const LINK_TOKEN = /^\[([^\]]+)\]\(([^)]+)\)$/;
