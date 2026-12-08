import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PagedQuery } from '@telperion/ng-pack/pagination';

import { PagerComponent } from './pager.component';

@Component({
  imports: [PagerComponent],
  template: `<tui-pager [query]="query" [page]="page()" [label]="label" />`,
})
class Host {
  readonly query = new PagedQuery({ pageSize: 10 });
  readonly page = signal<{ total: number; pageSize: number } | null>(null);
  label = 'Pages';
}

describe('PagerComponent', () => {
  const render = () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement.querySelector('tui-pager');
    const [previous, next] = Array.from(element.querySelectorAll('button'));

    return { fixture, host: fixture.componentInstance, element, previous, next, summary: () => element.querySelector('span')!.textContent!.trim() };
  };

  it('shows one empty page before the server answered', () => {
    const { previous, next, summary, element } = render();

    expect(summary()).toBe('Page 1 of 1 · 0 in all');
    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(true);
    expect(element.getAttribute('role')).toBe('navigation');
    expect(element.getAttribute('aria-label')).toBe('Pages');
  });

  it('moves the query between pages', () => {
    const { fixture, host, previous, next, summary } = render();

    host.page.set({ total: 25, pageSize: 10 });
    fixture.detectChanges();
    expect(summary()).toBe('Page 1 of 3 · 25 in all');
    expect(previous.disabled).toBe(true);

    next.click();
    next.click();
    fixture.detectChanges();
    expect(host.query.page()).toBe(3);
    expect(summary()).toBe('Page 3 of 3 · 25 in all');
    expect(next.disabled).toBe(true);

    previous.click();
    fixture.detectChanges();
    expect(host.query.page()).toBe(2);
    expect(host.query.queryParams()).toEqual({ page: '2', pageSize: '10' });
  });

  it('words the summary with the summary input', () => {
    const fixture = TestBed.createComponent(PagerComponent);
    fixture.componentRef.setInput('query', TestBed.runInInjectionContext(() => new PagedQuery()));
    fixture.componentRef.setInput('page', { total: 60, pageSize: 25 });
    fixture.componentRef.setInput('summary', ({ page, pageCount }: { page: number; pageCount: number }) => `${page}/${pageCount}`);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('span').textContent.trim()).toBe('1/3');
  });
});
