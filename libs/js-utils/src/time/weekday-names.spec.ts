import { weekdayNames } from './weekday-names';

describe('weekdayNames', () => {
  it('names the days from Monday on, in the language', () => {
    expect(weekdayNames('en')).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
    expect(weekdayNames('tr')).toEqual(['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']);
  });

  it('shortens the names', () => {
    expect(weekdayNames('tr', { width: 'short' })).toEqual(['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']);
    expect(weekdayNames('en', { width: 'narrow' })).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
  });

  it('starts with the given day', () => {
    expect(weekdayNames('en', { width: 'short', firstDay: 7 })).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(weekdayNames('en', { width: 'short', firstDay: 6 })).toEqual(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  });

  it('uses the locale of the runtime without one', () => {
    expect(weekdayNames()).toEqual(weekdayNames(new Intl.DateTimeFormat().resolvedOptions().locale));
  });
});
