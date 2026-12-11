import { Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { loadConfig } from '../config/env.config';

@Injectable()
export class CryptoService {
  private readonly encryptionKey: Buffer;
  private readonly devicePepper: string;
  private readonly sessionSecret: string;

  constructor() {
    const cfg = loadConfig();
    this.encryptionKey = crypto
      .createHash('sha256')
      .update(cfg.appEncryptionKey)
      .digest();
    this.devicePepper = cfg.deviceKeyPepper;
    this.sessionSecret = cfg.sessionSecret;
  }

  async hashPassword(password: string): Promise<string> {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, 64, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });
    return `scrypt:${salt}:${derived.toString('hex')}`;
  }

  async verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }
    const [, salt, hexKey] = parts;
    if (!salt || !hexKey) return false;
    const expected = Buffer.from(hexKey, 'hex');
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, 64, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });
    if (expected.length !== derived.length) return false;
    return crypto.timingSafeEqual(expected, derived);
  }

  generateToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
  }

  generateDeviceApiKey(): { rawKey: string; prefix: string; hash: string } {
    const secret = crypto.randomBytes(24).toString('base64url');
    const rawKey = `tv_dev_${secret}`;
    const prefix = rawKey.slice(0, 14);
    const hash = this.hashDeviceApiKey(rawKey);
    return { rawKey, prefix, hash };
  }

  hashDeviceApiKey(rawKey: string): string {
    return crypto
      .createHmac('sha256', this.devicePepper)
      .update(rawKey)
      .digest('hex');
  }

  hashSessionToken(rawToken: string): string {
    return crypto
      .createHmac('sha256', this.sessionSecret)
      .update(rawToken)
      .digest('hex');
  }

  timingSafeEqualStr(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  encryptSecret(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  decryptSecret(ciphertext: string): string {
    const parts = ciphertext.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') {
      throw new Error('Invalid encrypted secret format');
    }
    const [, ivHex, tagHex, dataHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const data = Buffer.from(dataHex, 'hex');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      iv,
    );
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString('utf8');
  }

  maskToken(token: string): string {
    const colonIdx = token.indexOf(':');
    if (colonIdx > 0 && token.length > colonIdx + 6) {
      const botId = token.slice(0, colonIdx);
      const tail = token.slice(-4);
      return `${botId}:••••••••${tail}`;
    }
    if (token.length <= 8) return '••••••••';
    return `${token.slice(0, 4)}••••${token.slice(-4)}`;
  }
}
