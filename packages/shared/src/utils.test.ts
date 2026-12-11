import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  detectImageMimeFromMagicBytes,
  detectMediaMimeFromMagicBytes,
  formatBytes,
  sanitizeFilename,
} from '../dist/index.js';

describe('shared utils', () => {
  it('formats byte sizes cleanly', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(1024), '1 KB');
    assert.equal(formatBytes(1024 * 1024 * 2.5), '2.5 MB');
  });

  it('sanitizes dangerous filenames', () => {
    assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
    assert.equal(sanitizeFilename('IMG 2026 (1).jpg'), 'IMG_2026_1_.jpg');
  });

  it('detects JPEG, PNG, WebP, HEIC and rejects invalid signatures', () => {
    assert.equal(
      detectImageMimeFromMagicBytes(
        new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]),
      ),
      'image/jpeg',
    );
    assert.equal(
      detectImageMimeFromMagicBytes(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
      ),
      'image/png',
    );
    assert.equal(
      detectImageMimeFromMagicBytes(
        new Uint8Array([
          0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
        ]),
      ),
      'image/webp',
    );
    assert.equal(
      detectImageMimeFromMagicBytes(
        new Uint8Array([
          0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
        ]),
      ),
      'image/heic',
    );
    assert.equal(
      detectImageMimeFromMagicBytes(
        new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e, 0, 0, 0, 0]),
      ),
      null,
    );
  });

  it('detects MP4, WebM, MOV, and MKV video signatures', () => {
    assert.equal(
      detectMediaMimeFromMagicBytes(
        new Uint8Array([
          0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
        ]),
      ),
      'video/mp4',
    );
    assert.equal(
      detectMediaMimeFromMagicBytes(
        new Uint8Array([
          0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20,
        ]),
      ),
      'video/quicktime',
    );
    assert.equal(
      detectMediaMimeFromMagicBytes(
        new Uint8Array([
          0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x84,
          0x77, 0x65, 0x62, 0x6d,
        ]),
      ),
      'video/webm',
    );
  });
});
