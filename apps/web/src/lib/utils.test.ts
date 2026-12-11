import { describe, expect, it } from 'vitest';
import { formatRelativeTime, formatSourceLabel } from './utils';

describe('web utils', () => {
  it('formats upload source labels for UI', () => {
    expect(formatSourceLabel('MANUAL_WEB')).toBe('Web Upload');
    expect(formatSourceLabel('ANDROID_MACRODROID')).toBe('MacroDroid');
    expect(formatSourceLabel('ANDROID_TASKER')).toBe('Tasker');
    expect(formatSourceLabel('API')).toBe('Device API');
  });

  it('formats relative timestamps safely', () => {
    expect(formatRelativeTime(null)).toBe('Never');
    expect(formatRelativeTime(new Date().toISOString())).toBe('Just now');
  });
});
