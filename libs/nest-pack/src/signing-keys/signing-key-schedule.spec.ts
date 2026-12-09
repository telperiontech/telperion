import { days, hours, minutes } from '@telperion/js-utils/time';
import { describe, expect, it } from 'vitest';

import { type ScheduledKey, type SigningKeyPolicy, SigningKeySchedule } from './signing-key-schedule';

const { LEAD } = SigningKeySchedule;
const POLICY: SigningKeyPolicy = { rotationMs: days(30), retentionMs: hours(1) };
const T0 = new Date('2026-12-01T00:00:00Z');
/** A moment `ms` after T0. */
const at = (ms: number): Date => new Date(T0.getTime() + ms);
const key = (generation: number, activatesAt: Date): ScheduledKey => ({ generation, activatesAt });

describe('SigningKeySchedule', () => {
  describe('next', () => {
    it('adds a first key that signs at once', () => {
      expect(SigningKeySchedule.next([], T0, POLICY)).toEqual({ generation: 1, activatesAt: T0 });
    });

    it('adds nothing while the newest key is young', () => {
      const keys = [key(1, T0)];
      expect(SigningKeySchedule.next(keys, at(days(30) - LEAD - 1), POLICY)).toBeNull();
    });

    it('adds a successor LEAD before the rotation, signing LEAD later', () => {
      const keys = [key(1, T0)];
      const now = at(days(30) - LEAD);
      expect(SigningKeySchedule.next(keys, now, POLICY)).toEqual({ generation: 2, activatesAt: at(days(30)) });
    });

    it('adds no second successor while one is pending', () => {
      const keys = [key(1, T0), key(2, at(days(30)))];
      expect(SigningKeySchedule.next(keys, at(days(30) - minutes(5)), POLICY)).toBeNull();
    });

    it('rotates by command also when nothing is due, signing after LEAD or at once', () => {
      const keys = [key(1, T0)];
      expect(SigningKeySchedule.next(keys, at(hours(2)), POLICY, 'rotate')).toEqual({ generation: 2, activatesAt: at(hours(2) + LEAD) });
      expect(SigningKeySchedule.next(keys, at(hours(2)), POLICY, 'rotate-now')).toEqual({ generation: 2, activatesAt: at(hours(2)) });
    });

    it('adds a first key that signs at once also by command', () => {
      expect(SigningKeySchedule.next([], T0, POLICY, 'rotate')).toEqual({ generation: 1, activatesAt: T0 });
    });

    it('looks at the newest generation, whatever the order', () => {
      const keys = [key(3, at(days(60))), key(2, at(days(30)))];
      expect(SigningKeySchedule.next(keys, at(days(90) - LEAD), POLICY)).toEqual({ generation: 4, activatesAt: at(days(90)) });
    });
  });

  describe('current', () => {
    const keys = [key(2, at(days(30))), key(1, T0)];

    it('is the newest key that has activated', () => {
      expect(SigningKeySchedule.current(keys, at(days(30) - 1))?.generation).toBe(1);
      expect(SigningKeySchedule.current(keys, at(days(30)))?.generation).toBe(2);
    });

    it('is undefined without keys', () => {
      expect(SigningKeySchedule.current([], T0)).toBeUndefined();
    });
  });

  describe('states and publication', () => {
    const first = key(1, T0);
    const second = key(2, at(days(30)));
    const keys = [first, second];

    it('publishes a pending successor next to the current key', () => {
      const now = at(days(30) - minutes(5));
      expect(SigningKeySchedule.state(keys, first, now, POLICY)).toBe('current');
      expect(SigningKeySchedule.state(keys, second, now, POLICY)).toBe('pending');
      expect(SigningKeySchedule.published(keys, now, POLICY)).toEqual([first, second]);
      expect(SigningKeySchedule.retiresAt(keys, first, now)).toBeNull();
    });

    it('keeps a retired key published for the retention', () => {
      const now = at(days(30) + hours(1) - 1);
      expect(SigningKeySchedule.state(keys, first, now, POLICY)).toBe('retired');
      expect(SigningKeySchedule.retiresAt(keys, first, now)).toEqual(at(days(30)));
      expect(SigningKeySchedule.publishedUntil(keys, first, now, POLICY)).toEqual(at(days(30) + hours(1)));
      expect(SigningKeySchedule.published(keys, now, POLICY)).toEqual([first, second]);
      expect(SigningKeySchedule.expired(keys, now, POLICY)).toEqual([]);
    });

    it('drops a key once its last tokens have expired', () => {
      const now = at(days(30) + hours(1));
      expect(SigningKeySchedule.state(keys, first, now, POLICY)).toBe('expired');
      expect(SigningKeySchedule.published(keys, now, POLICY)).toEqual([second]);
      expect(SigningKeySchedule.expired(keys, now, POLICY)).toEqual([first]);
    });

    it('never expires the current key, however old', () => {
      expect(SigningKeySchedule.state([first], first, at(days(400)), POLICY)).toBe('current');
    });

    it('retires a key at its next activated successor when several followed', () => {
      const third = key(3, at(days(30) + minutes(1)));
      const now = at(days(30) + minutes(2));
      expect(SigningKeySchedule.retiresAt([first, second, third], first, now)).toEqual(at(days(30)));
      expect(SigningKeySchedule.retiresAt([first, second, third], second, now)).toEqual(third.activatesAt);
    });
  });
});
