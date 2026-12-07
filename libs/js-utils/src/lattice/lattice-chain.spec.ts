import { Lattice } from '@telperion/js-utils/lattice/lattice';
import { LatticeChain } from '@telperion/js-utils/lattice/lattice-chain';

describe('LatticeChain', () => {
  const chain = new LatticeChain(['instance', 'organization', 'team'], {
    'guests.allowed': { lattice: Lattice.and, default: true },
    'members.max': { lattice: Lattice.min.refine('whole number ≥ 0', value => value >= 0), default: Infinity, levels: ['organization'] },
    'mesh.max': { lattice: Lattice.min, default: 8 },
    sharing: { lattice: Lattice.order(['public', 'organization', 'private']), default: 'public', levels: ['instance', 'organization'] },
  });

  type Layer = LatticeChain.Layer<'instance' | 'organization' | 'team', 'env' | 'plan'>;

  const env: Layer = { level: 'instance', source: 'env', values: { 'guests.allowed': true, 'mesh.max': 12 } };
  const instance: Layer = { level: 'instance', values: { 'mesh.max': 10 } };
  const plan: Layer = { level: 'organization', source: 'plan', values: { 'members.max': 10, 'mesh.max': 6 } };
  const organization: Layer = { level: 'organization', values: { 'members.max': 50, sharing: 'organization' } };
  const team: Layer = { level: 'team', values: { 'guests.allowed': false, 'mesh.max': 4 } };

  it('should list its keys and levels', () => {
    expect(chain.keys).toEqual(['guests.allowed', 'members.max', 'mesh.max', 'sharing']);
    expect(chain.levels).toEqual(['instance', 'organization', 'team']);
  });

  describe('effective', () => {
    it('should meet the values along the layers', () => {
      expect(chain.effective([env, instance, plan, organization, team])).toEqual({
        'guests.allowed': false,
        'members.max': 10,
        'mesh.max': 4,
        sharing: 'organization',
      });
    });

    it('should use the defaults without layers', () => {
      expect(chain.effective([])).toEqual({ 'guests.allowed': true, 'members.max': Infinity, 'mesh.max': 8, sharing: 'public' });
    });

    it("should ignore values of levels that may not set a key, and values the key's lattice does not accept", () => {
      const ignored: Layer[] = [
        { level: 'team', values: { 'members.max': 1, sharing: 'private' } },
        { level: 'organization', values: { 'members.max': -1, 'mesh.max': '2', sharing: 'nobody', unknown: 1 } },
      ];

      expect(chain.effective(ignored)).toEqual(chain.effective([]));
    });

    it('should not use the default once a layer sets a key, even a wider value', () => {
      expect(chain.value('mesh.max', [env])).toBe(12);
    });
  });

  describe('explain', () => {
    it('should name the source of the layer that limits the value', () => {
      expect(chain.explain('members.max', [plan, organization])).toEqual({ value: 10, source: 'plan' });
      expect(chain.explain('mesh.max', [env, instance, organization])).toEqual({ value: 10, source: 'instance' });
    });

    it('should name the level of a layer without a source', () => {
      expect(chain.explain('guests.allowed', [env, team])).toEqual({ value: false, source: 'team' });
    });

    it('should keep the wider layer when a narrower one sets the same value', () => {
      expect(chain.explain('guests.allowed', [env, { level: 'team', values: { 'guests.allowed': true } }])).toEqual({ value: true, source: 'env' });
    });

    it('should name no source when the default holds', () => {
      expect(chain.explain('sharing', [env, team])).toEqual({ value: 'public', source: null });
    });
  });

  describe('problems', () => {
    it('should accept a change within the layers above', () => {
      expect(chain.problems('organization', { 'members.max': 5, 'mesh.max': 6, sharing: 'private' }, [env, instance, plan])).toEqual([]);
    });

    it('should accept null, which removes a value', () => {
      expect(chain.problems('team', { 'members.max': null, unknown: null }, [])).toEqual([]);
    });

    it('should name unknown keys', () => {
      expect(chain.problems('team', { colour: 'red' }, [])).toEqual([{ key: 'colour', reason: 'unknown' }]);
    });

    it('should name keys the level may not set', () => {
      expect(chain.problems('team', { 'members.max': 5 }, [])).toEqual([{ key: 'members.max', reason: 'level' }]);
    });

    it("should name values the key's lattice does not accept, with what it expects", () => {
      expect(chain.problems('organization', { 'members.max': -1, sharing: 'everyone' }, [])).toEqual([
        { key: 'members.max', reason: 'type', expected: 'whole number ≥ 0' },
        { key: 'sharing', reason: 'type', expected: '"public" > "organization" > "private"' },
      ]);
    });

    it('should name values wider than the layers above, with the limit and its source', () => {
      expect(chain.problems('organization', { 'members.max': 20, 'mesh.max': 11 }, [env, instance, plan])).toEqual([
        { key: 'members.max', reason: 'wider', limit: { value: 10, source: 'plan' } },
        { key: 'mesh.max', reason: 'wider', limit: { value: 6, source: 'plan' } },
      ]);
    });

    it('should check against the default when no layer above sets the key', () => {
      expect(chain.problems('team', { 'mesh.max': 9 }, [])).toEqual([{ key: 'mesh.max', reason: 'wider', limit: { value: 8, source: null } }]);
    });
  });

  describe('merge', () => {
    it('should replace values and remove the ones set to null', () => {
      expect(LatticeChain.merge({ 'mesh.max': 4, 'guests.allowed': false }, { 'mesh.max': 6, 'guests.allowed': null, sharing: 'private' })).toEqual({
        'mesh.max': 6,
        sharing: 'private',
      });
    });
  });

  describe('a record key', () => {
    const nested = new LatticeChain(['organization', 'team'], {
      security: { lattice: Lattice.record({ passwordMin: Lattice.max, sessionMinutes: Lattice.min }), default: {} },
    });

    it('should meet nested values key by key', () => {
      expect(
        nested.effective([
          { level: 'organization', values: { security: { passwordMin: 10, sessionMinutes: 60 } } },
          { level: 'team', values: { security: { passwordMin: 12 } } },
        ]),
      ).toEqual({ security: { passwordMin: 12, sessionMinutes: 60 } });
    });

    it('should refuse a nested value wider than the layers above', () => {
      expect(
        nested.problems('team', { security: { passwordMin: 12, sessionMinutes: 120 } }, [
          { level: 'organization', values: { security: { sessionMinutes: 60 } } },
        ]),
      ).toEqual([{ key: 'security', reason: 'wider', limit: { value: { sessionMinutes: 60 }, source: 'organization' } }]);
    });
  });
});

describe('LatticeChain README example', () => {
  it('should type-check and give the documented results', () => {
    const settings = new LatticeChain(['instance', 'organization', 'team'], {
      'members.max': { lattice: Lattice.min, default: Infinity, levels: ['organization'] },
      'guests.allowed': { lattice: Lattice.and, default: true },
    });
    const layers = [
      { level: 'instance', values: { 'guests.allowed': true } },
      { level: 'organization', source: 'plan', values: { 'members.max': 10 } },
      { level: 'organization', values: { 'members.max': 50, 'guests.allowed': false } },
    ] as const;
    const effective: { readonly 'members.max': number; readonly 'guests.allowed': boolean } = settings.effective(layers);
    const explained: Lattice.Sourced<number, 'instance' | 'organization' | 'team' | 'plan' | null> = settings.explain('members.max', layers);

    expect(effective).toEqual({ 'members.max': 10, 'guests.allowed': false });
    expect(explained).toEqual({ value: 10, source: 'plan' });
    expect(settings.problems('organization', { 'members.max': 20 }, layers.slice(0, 2))).toEqual([
      { key: 'members.max', reason: 'wider', limit: { value: 10, source: 'plan' } },
    ]);
  });
});
