import { supportsUnicode } from './supports-unicode';
import { ASCII_SYMBOLS, terminalSymbols, UNICODE_SYMBOLS } from './terminal-symbols';

describe('supportsUnicode', () => {
  it('should render Unicode everywhere but Windows', () => {
    expect(supportsUnicode({ platform: 'linux', env: {} })).toBe(true);
    expect(supportsUnicode({ platform: 'darwin', env: {} })).toBe(true);
  });

  it('should not render Unicode in the classic Windows console', () => {
    expect(supportsUnicode({ platform: 'win32', env: {} })).toBe(false);
  });

  it('should render Unicode on Windows with a UTF-8 code page or in Windows Terminal', () => {
    expect(supportsUnicode({ platform: 'win32', env: { OutputEncoding: 'Unicode (UTF-8)' } })).toBe(true);
    expect(supportsUnicode({ platform: 'win32', env: { WT_SESSION: 'a1b2' } })).toBe(true);
  });

  it('should honour FORCE_ASCII and NO_UNICODE before anything else', () => {
    expect(supportsUnicode({ platform: 'linux', env: { FORCE_ASCII: '1' } })).toBe(false);
    expect(supportsUnicode({ platform: 'win32', env: { NO_UNICODE: '1', WT_SESSION: 'a1b2', FORCE_UNICODE: '1' } })).toBe(false);
  });

  it('should honour FORCE_UNICODE in the classic Windows console', () => {
    expect(supportsUnicode({ platform: 'win32', env: { FORCE_UNICODE: '1' } })).toBe(true);
  });

  it('should read this process by default', () => {
    expect(supportsUnicode()).toBe(supportsUnicode({ env: process.env, platform: process.platform }));
  });
});

describe('terminalSymbols', () => {
  it('should give the Unicode markers when the terminal renders them', () => {
    expect(terminalSymbols({ platform: 'linux', env: {} })).toEqual({ ok: '✓', fail: '✗', warn: '⚠', info: 'ℹ' });
  });

  it('should give the ASCII markers otherwise', () => {
    expect(terminalSymbols({ platform: 'win32', env: {} })).toEqual({ ok: '[OK]', fail: '[FAIL]', warn: '[WARN]', info: '[INFO]' });
  });

  it('should return the frozen shared sets', () => {
    expect(terminalSymbols({ platform: 'linux', env: {} })).toBe(UNICODE_SYMBOLS);
    expect(terminalSymbols({ platform: 'win32', env: {} })).toBe(ASCII_SYMBOLS);
    expect(Object.isFrozen(UNICODE_SYMBOLS)).toBe(true);
  });
});
