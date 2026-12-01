import { Page } from './page';

describe('Page', () => {
  it('should hold the items, the total and the query page', () => {
    const page = Page.of(['a', 'b'], 12, { page: 2, pageSize: 2 });

    expect(page).toBeInstanceOf(Page);
    expect(page).toEqual({ items: ['a', 'b'], total: 12, page: 2, pageSize: 2 });
    expect(JSON.parse(JSON.stringify(page))).toEqual({ items: ['a', 'b'], total: 12, page: 2, pageSize: 2 });
  });

  it('should type the items', () => {
    expectTypeOf(Page.of([1, 2], 2, { page: 1, pageSize: 25 })).toEqualTypeOf<Page<number>>();
  });
});
