import { Component, Directive } from '@angular/core';
import { outputFromObservable } from '@angular/core/rxjs-interop';
import { TestBed } from '@angular/core/testing';

import { fromHostEvent } from './from-host-event';

@Directive({ selector: 'board-element' })
class BoardEvents {
  readonly itemOpen = outputFromObservable(fromHostEvent<CustomEvent<string>>('cevik:item-open'));
}

@Component({
  imports: [BoardEvents],
  template: `
    @if (shown) {
      <board-element (itemOpen)="opened.push($event.detail)"></board-element>
    }
  `,
})
class Board {
  shown = true;
  readonly opened: string[] = [];
}

describe('fromHostEvent', () => {
  async function render() {
    const fixture = TestBed.createComponent(Board);
    await fixture.whenStable();

    return { fixture, element: fixture.nativeElement.querySelector('board-element') as HTMLElement };
  }

  it('re-emits the host element events whose names have a colon through an output', async () => {
    const { fixture, element } = await render();

    element.dispatchEvent(new CustomEvent('cevik:item-open', { detail: 'i1' }));
    element.dispatchEvent(new CustomEvent('item-open', { detail: 'other' }));

    expect(fixture.componentInstance.opened).toEqual(['i1']);
  });

  it('stops listening once the directive is destroyed', async () => {
    const { fixture, element } = await render();

    fixture.componentInstance.shown = false;
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    element.dispatchEvent(new CustomEvent('cevik:item-open', { detail: 'late' }));

    expect(fixture.componentInstance.opened).toEqual([]);
  });
});
