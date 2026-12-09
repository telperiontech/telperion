/**
 * `crypto` on fetch runtimes without Node built-ins, see {@link FetchBundling}. Nest hashes module ids only with
 * `moduleIdGeneratorAlgorithm: 'deep-hash'` and signs only signed cookies, so these throw when called.
 */
const unavailable =
  (name: string) =>
  (): never => {
    throw new Error(`crypto.${name} is not available on this runtime`);
  };

/** Throws: Nest calls it only for `moduleIdGeneratorAlgorithm: 'deep-hash'` */
export const createHash = unavailable('createHash');

/** Throws: Nest calls it only for signed cookies */
export const createHmac = unavailable('createHmac');

/** Throws: Nest calls it only for signed cookies */
export const timingSafeEqual = unavailable('timingSafeEqual');
