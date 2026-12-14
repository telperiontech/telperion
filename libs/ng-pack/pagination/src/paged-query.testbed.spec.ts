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

  describe('filters', () => {
    interface Filters {
      status: 'active' | 'invited' | null;
      archived: boolean;
    }

    it('has no filters before the form gives any', () => {
      const query = new PagedQuery<Filters>({ injector });

      expect(query.filters()).toEqual({});
      expect(query.queryParams()).toEqual({ page: '1', pageSize: '25' });
    });

    it('takes the other values of the form as filters, at once', () => {
      const query = new PagedQuery<Filters>({ injector, debounce: 10 });

      query.searches.next({ search: '', status: 'active', archived: true });

      expect(query.filters()).toEqual({ status: 'active', archived: 'true' });
      expect(query.queryParams()).toEqual({ page: '1', pageSize: '25', status: 'active', archived: 'true' });
      expect(query.query()).toEqual({ page: 1, pageSize: 25 });
    });

    it('leaves empty filters out', () => {
      const query = new PagedQuery<Filters & { owner: string; from?: string; level: number }>({ injector });

      query.searches.next({ search: '', status: null, archived: false, owner: '', from: undefined, level: 0 });

      expect(query.filters()).toEqual({ level: '0' });
    });

    it('carries the search and the filters of one form', async () => {
      const query = new PagedQuery<Filters>({ injector, debounce: 10 });

      query.searches.next({ search: ' ada ', status: 'invited', archived: false });
      expect(query.queryParams()).toEqual({ page: '1', pageSize: '25', status: 'invited' });

      await settle();
      expect(query.queryParams()).toEqual({ page: '1', pageSize: '25', search: 'ada', status: 'invited' });
    });

    it('starts over at the first page when a filter changes, and keeps the page for the same filters', () => {
      const query = new PagedQuery<Filters>({ injector });

      query.searches.next({ status: 'active', archived: false });
      query.page.set(3);

      query.searches.next({ archived: false, status: 'active' });
      expect(query.page()).toBe(3);

      query.searches.next({ status: 'active', archived: true });
      expect(query.page()).toBe(1);

      query.page.set(2);
      query.searches.next({ status: null, archived: true });
      expect(query.page()).toBe(1);
    });

    it('keeps the page while the search is typed, until the search changes', async () => {
      const query = new PagedQuery<Filters>({ injector, debounce: 10 });

      query.searches.next({ search: '', status: 'active', archived: false });
      query.page.set(3);
      query.searches.next({ search: 'a', status: 'active', archived: false });
      expect(query.page()).toBe(3);

      await settle();
      expect(query.page()).toBe(1);
    });

    it('maps the values with the filters option', () => {
      const query = new PagedQuery<{ from: Date | null; tags: string[] }>({
        injector,
        filters: ({ from, tags = [] }) => ({ since: from?.toISOString().slice(0, 10), tags: tags.join(',') }),
      });

      query.searches.next({ from: new Date('2026-03-04T10:00:00Z'), tags: ['a', 'b'] });
      expect(query.filters()).toEqual({ since: '2026-03-04', tags: 'a,b' });

      query.searches.next({ from: null, tags: [] });
      expect(query.filters()).toEqual({});
    });

    it('keeps the page, the page size and the search its own', async () => {
      const query = new PagedQuery<{ term: string }>({ injector, debounce: 10, filters: ({ term }) => ({ page: 9, pageSize: 1, search: term }) });

      query.searches.next({ search: 'ada', term: 'other' });
      await settle();

      expect(query.queryParams()).toEqual({ page: '1', pageSize: '25', search: 'ada' });
    });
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
