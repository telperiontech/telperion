/**
 * The iframe channel between the docs page and the lab frame. Namespaced, so it never answers
 * another remote's messenger traffic in the shell.
 */
export const LAB_CHANNEL = 'osw-sse:lab';
