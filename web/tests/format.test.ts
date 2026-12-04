import { describe, expect, it } from 'vitest';
import { maskMobile } from '@/lib/format';

describe('maskMobile', () => {
  it('masks the middle digits', () => {
    expect(maskMobile('+639171234521')).toBe('0917 ••• 4521');
  });
  it('handles missing numbers', () => {
    expect(maskMobile(null)).toBe('—');
  });
});
