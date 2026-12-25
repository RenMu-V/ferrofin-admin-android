import { describe, expect, it } from 'vitest';
import { computeShuffleExcludes, formatBytes, formatDurationSeconds } from './format';

describe('format and shuffle helpers', () => {
  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024 * 12.5)).toBe('12.5 MB');
  });

  it('formats watch durations in Chinese', () => {
    expect(formatDurationSeconds(0)).toBe('0 分钟');
    expect(formatDurationSeconds(1800)).toBe('30 分钟');
    expect(formatDurationSeconds(5400)).toBe('1 小时 30 分');
  });

  it('cycles exclude IDs without repeating until full pool is exhausted', () => {
    expect(computeShuffleExcludes(['a', 'b'], ['c', 'd'], 10)).toEqual(['a', 'b', 'c', 'd']);
    expect(computeShuffleExcludes(['a', 'b', 'c', 'd'], ['e', 'f'], 6)).toEqual(['e', 'f']);
  });
});
