import { labels } from './labels';
import { PromtextNameError } from './promtext-name-error';
import { sample } from './sample';

describe('PromtextNameError', () => {
  it.each(['x_total', 'ns:rule_5m', '_x', 'A'])('accepts the metric name %s', (name) => {
    expect(PromtextNameError.metric(name)).toBe(name);
  });

  it.each(['', '5x', 'x-y', 'x y', 'ç'])('rejects the metric name %j', (name) => {
    expect(() => sample(name, 1)).toThrow(PromtextNameError);
  });

  it.each(['', 'a:b', '1a', '__reserved', 'a-b'])('rejects the label name %j', (name) => {
    expect(() => labels({ [name]: 1 })).toThrow(PromtextNameError);
  });

  it('rejects a label the writer generates', () => {
    expect(() => labels({ le: 1 }, { le: '+Inf' })).toThrow(/set by the writer/);
  });

  it('names the invalid name and its kind', () => {
    const error = new PromtextNameError('metric', 'x-y');
    expect([error.name, error.kind, error.invalid]).toEqual(['PromtextNameError', 'metric', 'x-y']);
    expect(error.message).toContain('"x-y"');
  });
});
