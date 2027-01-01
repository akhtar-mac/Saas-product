import { describe, expect, it } from 'vitest';
import { resolveKolkataRange, kolkataYmd } from './kolkata-dates.js';

describe('kolkata date ranges', () => {
  it('uses Asia/Kolkata calendar dates', () => {
    // 2026-12-24 20:00 UTC is already 2026-12-25 in India.
    expect(kolkataYmd(new Date('2026-12-24T20:00:00.000Z'))).toBe('2026-12-25');
  });

  it('builds today bounds in IST', () => {
    const range = resolveKolkataRange({ period: 'today' });
    expect(range.period).toBe('today');
    expect(range.fromYmd).toBe(range.toYmd);
    expect(range.from?.toISOString()).toContain('T18:30:00.000Z');
  });
});
