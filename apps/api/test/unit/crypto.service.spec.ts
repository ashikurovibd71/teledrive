import { describe, expect, it } from 'vitest';
import { CryptoService } from '../../src/common/crypto/crypto.service';

describe('CryptoService', () => {
  const cryptoService = new CryptoService();

  it('hashes and verifies passwords with scrypt', async () => {
    const hash = await cryptoService.hashPassword('SuperSecretPass123!');
    expect(hash.startsWith('scrypt:')).toBe(true);
    expect(await cryptoService.verifyPassword('SuperSecretPass123!', hash)).toBe(
      true,
    );
    expect(await cryptoService.verifyPassword('WrongPassword', hash)).toBe(
      false,
    );
  });

  it('encrypts and decrypts secrets with AES-256-GCM', () => {
    const rawToken = '123456789:AAF-secret-bot-token-value-12345';
    const encrypted = cryptoService.encryptSecret(rawToken);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain(rawToken);
    expect(cryptoService.decryptSecret(encrypted)).toBe(rawToken);
  });

  it('masks bot tokens without leaking secret characters', () => {
    const masked = cryptoService.maskToken('123456789:AAF_secret_token_9876');
    expect(masked).toContain('123456789:');
    expect(masked).toContain('9876');
    expect(masked).not.toContain('AAF_secret');
  });

  it('generates prefixed device API keys and hashes them deterministically', () => {
    const key = cryptoService.generateDeviceApiKey();
    expect(key.rawKey.startsWith('tv_dev_')).toBe(true);
    expect(key.prefix).toBe(key.rawKey.slice(0, 14));
    expect(cryptoService.hashDeviceApiKey(key.rawKey)).toBe(key.hash);
  });
});
