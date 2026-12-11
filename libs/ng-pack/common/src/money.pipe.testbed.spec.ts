import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { MoneyPipe } from './money.pipe';

@Component({
  imports: [MoneyPipe],
  template: `<span>{{ amount() | money: currency() : { locale: 'en-US' } }}</span>`,
})
class PriceComponent {
  readonly amount = signal<number | null>(1900);
  readonly currency = signal('EUR');
}

describe('MoneyPipe', () => {
  it('formats minor units with the currency\'s decimals', async () => {
    const fixture = TestBed.createComponent(PriceComponent);
    const text = () => (fixture.nativeElement as HTMLElement).textContent?.trim();

    await fixture.whenStable();
    expect(text()).toBe('€19.00');

    fixture.componentInstance.amount.set(500);
    fixture.componentInstance.currency.set('JPY');
    await fixture.whenStable();
    expect(text()).toBe('¥500');

    fixture.componentInstance.amount.set(null);
    await fixture.whenStable();
    expect(text()).toBe('');
  });

  it('formats in the runtime\'s locale by default', () => {
    expect(new MoneyPipe().transform(1900, 'EUR')).toBe(new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(19));
    expect(new MoneyPipe().transform(undefined, 'EUR')).toBe('');
  });
});
