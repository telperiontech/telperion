import { histogram } from './histogram';
import { PromtextNameError } from './promtext-name-error';
import { summary } from './summary';

describe('promtext summaries and histograms', () => {
  it('writes a summary with quantiles, sum and count per series', () => {
    expect(
      summary({ name: 'rpc_seconds', help: 'RPC time.', series: [{ labels: { m: 'get' }, quantiles: [[0.5, 0.01], [0.99, 0.2]], sum: 4.5, count: 100 }] }),
    ).toBe(
      '# HELP rpc_seconds RPC time.\n# TYPE rpc_seconds summary\n' +
        'rpc_seconds{m="get",quantile="0.5"} 0.01\nrpc_seconds{m="get",quantile="0.99"} 0.2\n' +
        'rpc_seconds_sum{m="get"} 4.5\nrpc_seconds_count{m="get"} 100\n',
    );
  });

  it('writes a histogram and adds the +Inf bucket', () => {
    expect(histogram({ name: 'size_bytes', help: 'Sizes.', series: [{ buckets: [[256, 1], [1024, 3]], sum: 2000, count: 4 }] })).toBe(
      '# HELP size_bytes Sizes.\n# TYPE size_bytes histogram\n' +
        'size_bytes_bucket{le="256"} 1\nsize_bytes_bucket{le="1024"} 3\nsize_bytes_bucket{le="+Inf"} 4\n' +
        'size_bytes_sum 2000\nsize_bytes_count 4\n',
    );
  });

  it('keeps a +Inf bucket the caller gave', () => {
    const text = histogram({ name: 'h', help: 'H.', series: [{ buckets: [[1, 1], [Infinity, 2]], sum: 3, count: 2 }] });
    expect(text.match(/le="\+Inf"/g)).toHaveLength(1);
  });

  it('rejects labels the writer sets', () => {
    expect(() => summary({ name: 's', help: 'S.', series: [{ labels: { quantile: 'x' }, quantiles: [[0.5, 1]], sum: 1, count: 1 }] })).toThrow(PromtextNameError);
    expect(() => histogram({ name: 'h', help: 'H.', series: [{ labels: { le: 'x' }, buckets: [[1, 1]], sum: 1, count: 1 }] })).toThrow(PromtextNameError);
  });
});
