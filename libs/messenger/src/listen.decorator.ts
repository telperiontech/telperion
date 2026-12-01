import { ListenerStorage } from './listener-storage.type';
import { MESSAGE_LISTENERS } from './selectors';

type ListenerOwner = { [MESSAGE_LISTENERS]?: ListenerStorage };
type Listener = ListenerStorage extends Map<string, (infer L)[]> ? L : never;

/**
 * Decorate a generator method to listen messages of a domain and reply them by using `yield`
 *
 * Each class keeps its own listeners: a subclass's `@Listen` methods are added to the subclass only,
 * never to the class it extends, and a host answers with the listeners of its class and all of its ancestors.
 *
 * @param path Acts like an api endpoint path of an XHR for extensions messaging
 */
export function Listen(path?: string): MethodDecorator {
  return function(target, key, descriptor) {
    const owner = target.constructor as ListenerOwner;
    const listeners = Object.prototype.hasOwnProperty.call(owner, MESSAGE_LISTENERS)
      ? owner[MESSAGE_LISTENERS]!
      : (owner[MESSAGE_LISTENERS] = new Map());
    const name = (path ?? key) as string;

    listeners.set(name, [...(listeners.get(name) ?? []), descriptor.value as Listener]);
  };
}
