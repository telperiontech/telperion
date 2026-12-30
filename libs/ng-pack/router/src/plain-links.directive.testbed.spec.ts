import { APP_BASE_HREF } from '@angular/common';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { PlainLinksDirective } from './plain-links.directive';

@Component({ template: '' })
class Page {}

@Component({
  imports: [PlainLinksDirective],
  template: `
    <article tngPlainLinks [innerHTML]="html()"></article>
    <section [tngPlainLinks]="isPage" [innerHTML]="html()"></section>
  `,
})
class Host {
  readonly html = signal('');
  readonly isPage = ({ pathname }: URL) => !pathname.startsWith('/app/files/');
}

describe('PlainLinksDirective', () => {
  /** Clicks the link in `selector`; whether the browser would follow it */
  async function click(href: string, selector = 'article') {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', component: Page }]), { provide: APP_BASE_HREF, useValue: '/app' }],
    });

    const fixture = TestBed.createComponent(Host);
    const router = TestBed.inject(Router);
    const element = fixture.nativeElement as HTMLElement;
    let followed = false;

    fixture.componentInstance.html.set(`<a href="${href}">Link</a>`);
    await fixture.whenStable();
    // After the directive; jsdom cannot navigate
    element.addEventListener('click', event => {
      followed = !event.defaultPrevented;
      event.preventDefault();
    });
    element.querySelector<HTMLElement>(`${selector} a`)!.click();
    await fixture.whenStable();

    return { followed, url: router.url };
  }

  it('goes to a page of the app with the router', async () => {
    expect(await click('/app/projects/7?tab=a#top')).toEqual({ followed: false, url: '/projects/7?tab=a#top' });
    TestBed.resetTestingModule();
    expect(await click('/app')).toEqual({ followed: false, url: '/' });
  });

  it.each(['/blog', '/application', 'https://example.com/app/a'])('leaves %s, which is not in the app, to the browser', async href => {
    expect(await click(href)).toEqual({ followed: true, url: '/' });
  });

  it('leaves what is no page to the browser', async () => {
    expect(await click('/app/files/a.pdf', 'section')).toEqual({ followed: true, url: '/' });
    TestBed.resetTestingModule();
    expect(await click('/app/projects', 'section')).toEqual({ followed: false, url: '/projects' });
  });
});
