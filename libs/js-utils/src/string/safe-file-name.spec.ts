import { safeFileName } from './safe-file-name';

const bytes = (text: string) => new TextEncoder().encode(text).length;

describe('Safe File Name Function', () => {
  it.each([
    ['report.pdf', 'report.pdf'],
    ['Çınaraltı 東京 🎉.txt', 'Çınaraltı 東京 🎉.txt'],
    ['archive.tar.gz', 'archive.tar.gz'],
    ['README', 'README'],
  ])('should keep %p', (name, expected) => {
    expect(safeFileName(name)).toBe(expected);
  });

  it.each([
    ['../../etc/passwd', '_.._etc_passwd'],
    ['C:\\Windows\\a.txt', 'C__Windows_a.txt'],
    ['a<b>c:"d|e?f*.txt', 'a_b_c__d_e_f_.txt'],
    ['line\nbreak\u0000\u007f\u0085.txt', 'line_break___.txt'],
    ['half \ud83d.txt', 'half _.txt'],
  ])('should replace what a system refuses in %p', (name, expected) => {
    expect(safeFileName(name)).toBe(expected);
  });

  it('should remove marks that hide the real extension', () => {
    expect(safeFileName('photo\u202Egpj.exe')).toBe('photogpj.exe');
    expect(safeFileName('\u2066a\u2069.txt\u200F')).toBe('a.txt');
  });

  it.each([
    ['.env', 'env'],
    [' a.txt', 'a.txt'],
    ['a.txt. .', 'a.txt'],
    ['\u200E.hidden', 'hidden'],
  ])('should trim the dots and spaces around %p', (name, expected) => {
    expect(safeFileName(name)).toBe(expected);
  });

  it.each(['CON', 'nul.txt', 'Aux.tar.gz', 'prn', 'COM1.log', 'lpt9', 'com¹', 'con .txt', 'CONIN$'])('should mark the device name %p', name => {
    expect(safeFileName(name)).toBe(`_${name}`);
  });

  it.each(['console.log', 'COM10', 'com', 'icon.png', 'null.txt'])('should not mark %p', name => {
    expect(safeFileName(name)).toBe(name);
  });

  it.each(['', '...', ' . ', '\u202E'])('should fall back for %p', name => {
    expect(safeFileName(name)).toBe('file');
    expect(safeFileName(name, { fallback: 'untitled' })).toBe('untitled');
  });

  it('should shorten before the extension, counted in bytes', () => {
    expect(safeFileName('holiday.jpeg', { maxBytes: 9 })).toBe('holi.jpeg');
    expect(safeFileName('写'.repeat(300) + '.txt')).toBe('写'.repeat(78) + '.txt');
    expect(bytes(safeFileName('x'.repeat(1000)))).toBe(240);
  });

  it('should not cut inside a character', () => {
    const name = safeFileName('😀'.repeat(150) + 'a.txt', { maxBytes: 10 });

    expect(name).toBe('😀.txt');
  });

  it('should not take a long end of a sentence for an extension', () => {
    expect(safeFileName('Dr. Strangelove and the rest of it', { maxBytes: 15 })).toBe('Dr. Strangelove');
  });

  it('should leave no dot, space or device name at the cut', () => {
    expect(safeFileName('ab cd', { maxBytes: 3 })).toBe('ab');
    expect(safeFileName('console', { maxBytes: 3 })).toBe('_co');
    expect(safeFileName('console.txt', { maxBytes: 7 })).toBe('_co.txt');
  });

  it('should cut the extension when it leaves no room for a name', () => {
    expect(safeFileName('a.jpeg', { maxBytes: 4 })).toBe('a.jp');
    expect(safeFileName('写.txt', { maxBytes: 5 })).toBe('写.t');
  });

  it('should keep the extension of a long name that ends in dots and spaces', () => {
    expect(safeFileName('x'.repeat(300) + '.txt. .')).toBe('x'.repeat(236) + '.txt');
  });

  it('should take linear time on a long run of spaces', () => {
    const started = performance.now();

    expect(safeFileName('a' + ' '.repeat(1_000_000) + 'b')).toBe('a');
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
