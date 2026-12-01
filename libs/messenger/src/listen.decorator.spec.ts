// tslint:disable:no-empty max-classes-per-file

import { Listen } from './listen.decorator';
import { ListenerStorage } from './listener-storage.type';
import { MESSAGE_LISTENERS } from './selectors';

const listenersOf = (type: object) => (type as { [MESSAGE_LISTENERS]?: ListenerStorage })[MESSAGE_LISTENERS];

describe('Listen Decorator', () => {
  it('should initialize properly', () => {
    class Foo {
      @Listen('bar')
      public barListener() {}
    }

    const foo = new Foo();

    expect(foo.barListener).toBeTruthy();
  });

  it('registers the method under the path, or under the method name without one', () => {
    class Foo {
      @Listen('bar')
      public barListener() {}

      @Listen()
      public baz() {}
    }

    expect([...listenersOf(Foo)!.keys()]).toEqual(['bar', 'baz']);
    expect(listenersOf(Foo)!.get('bar')).toEqual([Foo.prototype.barListener]);
  });

  it('keeps every listener of the same path', () => {
    class Foo {
      @Listen('bar')
      public first() {}

      @Listen('bar')
      public second() {}
    }

    expect(listenersOf(Foo)!.get('bar')).toEqual([Foo.prototype.first, Foo.prototype.second]);
  });

  it('adds the listeners of a subclass to the subclass only', () => {
    class Parent {
      @Listen('parent')
      public parent() {}
    }

    class Child extends Parent {
      @Listen('child')
      public child() {}
    }

    class Sibling extends Parent {}

    expect([...listenersOf(Parent)!.keys()]).toEqual(['parent']);
    expect([...listenersOf(Child)!.keys()]).toEqual(['child']);
    expect(Object.prototype.hasOwnProperty.call(Sibling, MESSAGE_LISTENERS)).toBe(false);
  });
});
