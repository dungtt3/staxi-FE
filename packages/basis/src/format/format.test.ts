import { describe, expect, it } from 'vitest';
import { EMPTY_VALUE, formatDate, formatDateTime, formatMoney, formatNumber, formatPercent, formatPlate, formatTime, formatWeight } from './index';

describe('formatMoney (R1)', () => {
  it('uses dot thousands, ₫ and a real minus sign', () => {
    expect(formatMoney(-4536000)).toBe('\u22124.536.000 ₫');
    expect(formatMoney(1250000)).toBe('1.250.000 ₫');
  });
  it('signs positive amounts on request', () => {
    expect(formatMoney(50000000, { signed: true })).toBe('+50.000.000 ₫');
    expect(formatMoney(0, { signed: true })).toBe('0 ₫');
  });
  it('never prints a negative zero', () => {
    expect(formatMoney(-0.4)).toBe('0 ₫');
    expect(formatMoney(-0.6)).toBe('−1 ₫');
  });
  it('shows an em dash for non-finite values', () => {
    expect(formatMoney(Number.NaN)).toBe(EMPTY_VALUE);
    expect(formatMoney(Infinity)).toBe(EMPTY_VALUE);
    expect(formatMoney(null)).toBe(EMPTY_VALUE);
  });
});

describe('decimals (R2)', () => {
  it('uses a comma as decimal separator', () => {
    expect(formatNumber(95.8, 1)).toBe('95,8');
    expect(formatPercent(95.8)).toBe('95,8%');
    expect(formatNumber(23.8, 1)).toBe('23,8');
  });
  it('formats negative numbers with a minus sign', () => {
    expect(formatNumber(-1234.5, 1)).toBe('\u22121.234,5');
  });
  it('formats weight', () => {
    expect(formatWeight(18000)).toBe('18.000 kg');
  });
});

describe('dates and plates', () => {
  it('formats dates and times', () => {
    const d = new Date(2026, 11, 9, 14, 5, 12);
    expect(formatDate(d)).toBe('09/12/2026');
    expect(formatTime(d)).toBe('14:05');
    expect(formatTime(d, true)).toBe('14:05:12');
    expect(formatDateTime(d)).toBe('09/12/2026 14:05');
    expect(formatDate('not a date')).toBe(EMPTY_VALUE);
  });
  it('normalises plates', () => {
    expect(formatPlate('29h12345')).toBe('29H-123.45');
    expect(formatPlate('30F-456.12')).toBe('30F-456.12');
    expect(formatPlate(' abc ')).toBe('abc');
  });
});
