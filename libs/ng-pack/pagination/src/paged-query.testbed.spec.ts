import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { PagedQuery } from './paged-query';

/** Waits past the 10 ms debounce the specs use */
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('PagedQuery', () => {
  let injector: Injector;

  beforeEach(() => {
    injector = TestBed.inject(Injector);
  });

  it('starts at the first page without a search', () => {
    const query = new PagedQuery({ injector });

    expect(query.search()).toBe('');
    expect(query.page()).toBe(1);
    expect(query.query()).toEqual({ page: 1, pageSize: 25 });
    expect(query.queryParams()).toEqual({ page: '1', pageSize: '25' });
  });

  it('is created in an injection context', () => {
    const query = TestBed.runInInjectionContext(() => new PagedQuery({ pageSize: 10 }));

    expect(query.queryParams()).toEqual({ page: '1', pageSize: '10' });
  });

  it('takes the trimmed search once typing pauses', async () => {
    const query = new PagedQuery({ injector, debounce: 10 });

    query.searches.next({ search: ' a' });
    query.searches.next({ search: ' ada ' });
    expect(query.search()).toBe('');

    await settle();
    expect(query.search()).toBe('ada');
    expect(query.queryParams()).toEqual({ page: '1', pageSize: '25', search: 'ada' });
  });

  it('leaves an empty search out', async () => {
    const query = new PagedQuery({ injector, debounce: 10 });

    query.searches.next({ search: 'ada' });
    await settle();
    query.searches.next({ search: '   ' });
    await settle();
    expect(query.query()).toEqual({ page: 1, pageSize: 25 });

    query.searches.next({ search: null });
    query.searches.next({});
    await settle();
    expect(query.search()).toBe('');
  });

  it('starts over at the first page with a new search, and keeps the page for the same one', async () => {
    const query = new PagedQuery({ injector, debounce: 10 });

    query.page.set(3);
    expect(query.queryParams()).toEqual({ page: '3', pageSize: '25' });

    query.searches.next({ search: 'ada' });
    await settle();
    expect(query.page()).toBe(1);

    query.page.set(2);
    query.searches.next({ search: 'ada ' });
    await settle();
    expect(query.page()).toBe(2);
  });

  describe('pageCount', () => {
    it('counts the pages of a list', () => {
      expect(PagedQuery.pageCount({ total: 51, pageSize: 25 })).toBe(3);
      expect(PagedQuery.pageCount({ total: 50, pageSize: 25 })).toBe(2);
    });

    it('counts one page for an empty list and before an answer', () => {
      expect(PagedQuery.pageCount({ total: 0, pageSize: 25 })).toBe(1);
      expect(PagedQuery.pageCount(null)).toBe(1);
      expect(PagedQuery.pageCount(undefined)).toBe(1);
    });
  });
});
