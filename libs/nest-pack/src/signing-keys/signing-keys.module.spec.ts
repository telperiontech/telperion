import type { FactoryProvider } from '@nestjs/common';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { days } from '@telperion/js-utils/time/days';
import { AesGcmCipher } from '@telperion/node-utils/crypto';
import { MemoryRepository } from '@telperion/node-utils/testing/typeorm';
import { describe, expect, it, vi } from 'vitest';

import { SigningKeyRecord } from './signing-key.entity';
import { SigningKeys } from './signing-keys';
import { SigningKeysModule, type SigningKeysModuleSettings } from './signing-keys.module';
import { TestSigningKeys } from './testing';

describe('SigningKeysModule', () => {
  describe('legacyKey', () => {
    it('should read JWT_PRIVATE_KEY (base64 PEM) and JWT_KID together', () => {
      const { pem } = TestSigningKeys.pem();

      expect(SigningKeysModule.legacyKey({ JWT_PRIVATE_KEY: ` ${Buffer.from(pem).toString('base64')} `, JWT_KID: 'k0' })).toEqual({ pem, kid: 'k0' });
    });

    it('should answer null unless both are set', () => {
      expect(SigningKeysModule.legacyKey({ JWT_PRIVATE_KEY: 'cGVt' })).toBeNull();
      expect(SigningKeysModule.legacyKey({ JWT_KID: 'k0' })).toBeNull();
      expect(SigningKeysModule.legacyKey({ JWT_PRIVATE_KEY: ' ', JWT_KID: 'k0' })).toBeNull();
    });
  });

  describe('rotationMs', () => {
    it('should read SIGNING_KEY_ROTATION, 30 days by default', () => {
      expect(SigningKeysModule.rotationMs({ SIGNING_KEY_ROTATION: '7d' })).toBe(days(7));
      expect(SigningKeysModule.rotationMs({ SIGNING_KEY_ROTATION: '' })).toBe(days(30));
      expect(SigningKeysModule.rotationMs({})).toBe(days(30));
    });
  });

  describe('forRoot', () => {
    const settings: SigningKeysModuleSettings = {
      name: 'idp',
      policy: { rotationMs: days(30), retentionMs: days(1) },
      cipher: new AesGcmCipher(AesGcmCipher.generateKey()),
      legacyKey: null,
      connect: () => Promise.reject(new Error('no database in this test')),
    };

    it('should provide SigningKeys globally from the repository, the data source and the settings', () => {
      const module = SigningKeysModule.forRoot({ settings: { useFactory: () => settings }, dataSource: 'auth' });
      const provider = module.providers?.find((candidate): candidate is FactoryProvider => (candidate as FactoryProvider).provide === SigningKeys);

      expect(module.global).toBe(true);
      expect(module.exports).toEqual([SigningKeys]);
      expect(provider?.inject?.slice(0, 2)).toEqual([getRepositoryToken(SigningKeyRecord, 'auth'), getDataSourceToken('auth')]);
    });

    it('should announce changes with pg_notify on the service channel', async () => {
      const module = SigningKeysModule.forRoot({ settings: { useFactory: () => settings } });
      const provider = module.providers?.find((candidate): candidate is FactoryProvider => (candidate as FactoryProvider).provide === SigningKeys);
      const db = { query: vi.fn(async () => []) };
      const records = new MemoryRepository<SigningKeyRecord>({ primaryKey: 'kid' });
      const keys: SigningKeys = provider?.useFactory(records.asRepository(), db, settings);

      await keys.rotate(false);

      expect(db.query).toHaveBeenCalledWith('SELECT pg_notify($1, $2)', ['signing_key_idp', '']);
      expect(records.rows).toHaveLength(1);
      keys.onApplicationShutdown();
    });
  });
});
