import { family } from './family';
import { header } from './header';
import { labels } from './labels';
import { sample } from './sample';

describe('promtext families', () => {
  it('writes HELP, TYPE and labelled samples like go-kit promtext', () => {
    expect(header('x_total', 'counter', 'Things.') + sample('x_total', 3, { kind: 'a"b' }) + sample('x_ratio', 0.5)).toBe(
      '# HELP x_total Things.\n# TYPE x_total counter\nx_total{kind="a\\"b"} 3\nx_ratio 0.5\n',
    );
  });

  it('renders labels in order, numbers and booleans as text, none as empty', () => {
    expect(labels({ code: 4001, ok: true, route: '/r' })).toBe('{code="4001",ok="true",route="/r"}');
    expect(labels({})).toBe('');
    expect(labels({ route: '/r' }, { le: '+Inf' })).toBe('{route="/r",le="+Inf"}');
  });

  it('writes a family with its samples, or its header alone', () => {
    expect(
      family({
        name: 'relay_closes_total',
        type: 'counter',
        help: 'Closes by code.\nSee docs\\codes.',
        samples: [
          { labels: { code: '4001' }, value: 2 },
          { labels: { code: '4003' }, value: 1 },
        ],
      }),
    ).toBe(
      '# HELP relay_closes_total Closes by code.\\nSee docs\\\\codes.\n# TYPE relay_closes_total counter\n' +
        'relay_closes_total{code="4001"} 2\nrelay_closes_total{code="4003"} 1\n',
    );
    expect(family({ name: 'lag', type: 'gauge', help: 'Lag.', samples: [] })).toBe('# HELP lag Lag.\n# TYPE lag gauge\n');
  });
});
