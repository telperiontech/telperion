import { Inject, type InjectionToken, type Type } from '@nestjs/common';

/**
 * The metadata key TypeScript writes constructor parameter types under, which Nest reads (`PARAMTYPES_METADATA`).
 * Written here rather than imported from `@nestjs/common/constants`: `@nestjs/common` 11 has no `exports` map, so Node's ESM
 * loader cannot resolve the subpath without its `.js` extension.
 */
const PARAMTYPES_METADATA = 'design:paramtypes';

/**
 * Declares the constructor parameters of a class a factory created, one per injection token, in order.
 *
 * The classes of this package take their providers as a rest parameter (`constructor(...dependencies)`). Compilers
 * that emit decorator metadata write that as `design:paramtypes` `[Object]`, which Nest cannot resolve when no token
 * is injected ("Nest can't resolve dependencies of the … (?)"). So the metadata is replaced with one entry per token,
 * and each token is injected at its index.
 *
 * Internal to this package: not exported.
 *
 * @param target The class
 * @param tokens The tokens its constructor receives, in order
 */
export function injectDependencies(target: Type<unknown>, tokens: readonly InjectionToken[]): void {
  Reflect.defineMetadata(PARAMTYPES_METADATA, tokens.map(() => Object), target);
  tokens.forEach((token, index) => Inject(token)(target, undefined, index));
}
