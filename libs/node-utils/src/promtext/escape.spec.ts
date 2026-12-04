import { escapeHelp, quote } from './escape';
import { formatValue } from './format-value';

describe('promtext escaping', () => {
  it('escapes backslash and newline in help text, but not quotes', () => {
    expect(escapeHelp('a\\b\nc "d"')).toBe('a\\\\b\\nc "d"');
  });

  it('quotes label values with backslash, quote and newline escaped', () => {
    expect(quote('a\\b"c\nd')).toBe('"a\\\\b\\"c\\nd"');
  });

  it('writes special values as Prometheus reads them', () => {
    expect([Infinity, -Infinity, NaN, 0.5, 3, 1e21].map(formatValue)).toEqual(['+Inf', '-Inf', 'NaN', '0.5', '3', '1e+21']);
  });
});
