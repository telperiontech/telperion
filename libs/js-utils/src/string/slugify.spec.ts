import { slugify } from './slugify';

describe('Slugify Function', () => {
  it.each([
    ['Acme Kafe', 'acme-kafe'],
    ['Çınaraltı Kahvesi', 'cinaralti-kahvesi'],
    ['IŞIK & İNCİ Döner', 'isik-inci-doner'],
    ['Straße', 'strasse'],
    ['STRAẞE', 'strasse'],
    ['Smørrebrød Æble', 'smorrebrod-aeble'],
    ['Łódź', 'lodz'],
    ['Crème brûlée', 'creme-brulee'],
    ['ﬁne ２０２６', 'fine-2026'],
    ['a_b--c / d', 'a-b-c-d'],
    ['--- Acme ---', 'acme'],
  ])('should make %p %p', (text, expected) => {
    expect(slugify(text)).toBe(expected);
  });

  it.each(['', '  --- ', '東京', '🎉'])('should give an empty string for %p', text => {
    expect(slugify(text)).toBe('');
  });

  it('should treat decomposed and composed letters alike', () => {
    expect(slugify('Şölen'.normalize('NFD'))).toBe(slugify('Şölen'.normalize('NFC')));
  });

  it('should cut at the limit without a hyphen at the end', () => {
    expect(slugify('Çınaraltı Kahvesi', { limit: 12 })).toBe('cinaralti-ka');
    expect(slugify('Çınaraltı Kahvesi', { limit: 10 })).toBe('cinaralti');
    expect(slugify(' - Acme', { limit: 4 })).toBe('acme');
    expect(slugify('ßß', { limit: 3 })).toBe('sss');
    expect(slugify('Acme', { limit: 40 })).toBe('acme');
  });
});
