import type { InjectionToken, NestMiddleware, Type } from '@nestjs/common';

import { injectDependencies } from '../inject-dependencies';
import type { RegistryMiddlewareType } from './registry-options';

/**
 * Makes the middleware class of a registry what its factory returns: injectable with the product's providers, and
 * mountable with `handler()`.
 *
 * Internal to this package: not exported.
 *
 * @param target The class
 * @param inject The tokens its constructor receives, in order
 * @returns The class
 */
export function registryMiddlewareType<Instance extends NestMiddleware>(target: Type<Instance>, inject: readonly InjectionToken[]): RegistryMiddlewareType<Instance> {
  injectDependencies(target, inject);

  return Object.assign(target, {
    handler: ((app) => {
      const registry = app.get<Instance>(target);

      return (request, response, next) => void registry.use(request, response, next);
    }) satisfies RegistryMiddlewareType['handler'],
  });
}
