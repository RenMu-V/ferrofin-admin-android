import { describe, expect, it } from 'vitest';
import {
  base64ToUint8Array,
  composeServerUrl,
  formatError,
  serializeQuery,
  splitProtocolAndHost,
  toDataUri,
} from './client';

describe('api client helpers', () => {
  it('serializes query pairs and skips null/undefined', () => {
    expect(
      serializeQuery({
        name: 'Movies',
        refreshLibrary: true,
        limit: 50,
        empty: undefined,
        nope: null,
      })
    ).toEqual([
      ['name', 'Movies'],
      ['refreshLibrary', 'true'],
      ['limit', '50'],
    ]);
  });

  it('formats errors safely', () => {
    expect(formatError('连接超时')).toBe('连接超时');
    expect(formatError(new Error('HTTP 403'))).toBe('HTTP 403');
  });

  it('builds base64 image data URIs', () => {
    expect(toDataUri('image/webp', 'AAAA')).toBe('data:image/webp;base64,AAAA');
    expect(toDataUri('', 'AAAA')).toBe('data:image/jpeg;base64,AAAA');
  });

  it('composes server URLs from protocol toggle and host input', () => {
    expect(composeServerUrl('https', 'media.example.com')).toBe('https://media.example.com');
    expect(composeServerUrl('http', '192.168.1.10:8096')).toBe('http://192.168.1.10:8096');
    expect(composeServerUrl('https', 'http://10.0.0.5:8096')).toBe('http://10.0.0.5:8096');
    expect(splitProtocolAndHost('https://media.example.com/web')).toEqual({
      protocol: 'https',
      host: 'media.example.com/web',
    });
  });

  it('decodes base64 payloads into raw bytes and strips whitespace', () => {
    const bytes = base64ToUint8Array('SGVs\nbG8=');
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);
  });
});
