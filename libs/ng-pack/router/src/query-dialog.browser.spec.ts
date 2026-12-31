import { Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { DialogDirective } from '@telperion/ng-pack/dialog';

import { provideMemoryLocation } from './memory-location';
import { queryDialog } from './query-dialog';

const mayLeave = signal(true);
const asked = vi.fn(() => mayLeave());

@Component({
  imports: [DialogDirective],
  template: `<dialog [tngDialog]="item">@if (item.shown(); as id) { <p>Item {{ id }}</p> }</dialog>`,
  styles: `
    dialog { opacity: 0; transition: opacity 60ms, display 60ms allow-discrete, overlay 60ms allow-discrete; }
    dialog[open] { opacity: 1; }
  `,
})
class Page {
  readonly item = queryDialog('item');
}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class App {
  readonly location = inject(Location);
}

describe('queryDialog with [tngDialog]', () => {
  async function setup() {
    mayLeave.set(true);
    asked.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'items', component: Page, canDeactivate: [asked], runGuardsAndResolvers: 'always' }, { path: '**', component: App }]),
        provideMemoryLocation({ url: '/start' }),
      ],
    });

    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    router.initialNavigation();
    await vi.waitFor(() => expect(router.navigated).toBe(true));
    await router.navigateByUrl('/items');
    await fixture.whenStable();

    const element: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 150));
      await fixture.whenStable();
    };
    const open = async (id: string) => {
      const page = fixture.debugElement.query(({ componentInstance }) => componentInstance instanceof Page).componentInstance as Page;

      page.item.open(id);
      await settle();
    };

    return { element, router, settle, open, page: fixture.componentInstance };
  }

  it('closes on the element, on Back, and never twice', async () => {
    const { element, router, settle, open, page } = await setup();

    await open('42');
    expect(element.open).toBe(true);
    expect(element.textContent).toBe('Item 42');

    // What a form[method=dialog] does
    element.close();
    await settle();
    expect(router.url).toBe('/items');
    expect(element.open).toBe(false);

    await open('43');
    page.location.back();
    await settle();
    expect(element.open).toBe(false);
    // Its close event did not go back once more
    expect(router.url).toBe('/items');
  });

  it('shows an element that closed by itself again when the route refuses, and asks once', async () => {
    const { element, router, settle, open } = await setup();

    await open('42');
    mayLeave.set(false);
    asked.mockClear();
    element.close();
    await settle();
    expect(asked).toHaveBeenCalledOnce();
    expect(element.open).toBe(true);
    expect(element.textContent).toBe('Item 42');
    expect(router.url).toBe('/items?item=42');

    mayLeave.set(true);
    element.close();
    await settle();
    expect(element.open).toBe(false);
    expect(router.url).toBe('/items');
  });
});
