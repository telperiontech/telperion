import { Component, DOCUMENT, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { viewTransitionSignal } from './view-transition-signal';

@Component({ template: '<p>{{ editing() ? "editing" : "viewing" }}</p>' })
class Board {
  readonly source = signal(false);
  readonly editing = viewTransitionSignal(this.source, { types: (from, to) => [`${from}>${to}`] });
}

/** A `document.startViewTransition` that records what the update callback left in the DOM, and the types */
function fakeViewTransitions() {
  const types = new Set<string>();
  const shown: string[] = [];
  const document = TestBed.inject(DOCUMENT);
  let done: Promise<void> = Promise.resolve();

  document.startViewTransition = ((update: () => Promise<void>) => {
    shown.push(document.querySelector('p')?.textContent ?? '');
    done = update().then(() => {
      shown.push(document.querySelector('p')?.textContent ?? '');
    });

    return { types } as unknown as ViewTransition;
  }) as Document['startViewTransition'];

  return { types, shown, done: () => done };
}

describe('viewTransitionSignal', () => {
  afterEach(() => {
    delete (TestBed.inject(DOCUMENT) as Partial<Document>).startViewTransition;
  });

  async function setup() {
    const fixture = TestBed.createComponent(Board);
    await fixture.whenStable();

    return fixture;
  }

  it('reads its source', async () => {
    const fixture = await setup();

    fixture.componentInstance.source.set(true);

    expect(fixture.componentInstance.editing()).toBe(true);
  });

  it('writes inside a view transition that resolves once Angular has rendered the new value', async () => {
    const transitions = fakeViewTransitions();
    const fixture = await setup();

    fixture.componentInstance.editing.set(true);
    await transitions.done();

    expect(transitions.shown).toEqual(['viewing', 'editing']);
    expect(fixture.componentInstance.source()).toBe(true);
  });

  it('adds the types of the change to the transition', async () => {
    const transitions = fakeViewTransitions();
    const fixture = await setup();

    fixture.componentInstance.editing.update(editing => !editing);
    await transitions.done();

    expect([...transitions.types]).toEqual(['false>true']);
  });

  it('just writes where the browser has no view transitions', async () => {
    const fixture = await setup();

    expect(TestBed.inject(DOCUMENT).startViewTransition).toBeUndefined();

    fixture.componentInstance.editing.set(true);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toBe('editing');
  });
});
