import { describe, expect, it } from 'vitest';
import { EMPTY_VALUE, formatDate, formatDateTime, formatMoney, formatMoneyWords, formatNumber, formatPercent, formatPlate, formatTime, formatWeight } from './index';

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

describe('formatMoneyWords (R9)', () => {
  it('reads amounts in Vietnamese', () => {
    expect(formatMoneyWords(1250000)).toBe('Một triệu hai trăm năm mươi nghìn đồng');
    expect(formatMoneyWords(0)).toBe('Không đồng');
    expect(formatMoneyWords(1000000000)).toBe('Một tỷ đồng');
    expect(formatMoneyWords(105000)).toBe('Một trăm linh năm nghìn đồng');
  });
  it('applies mốt, tư, lăm and mười rules', () => {
    expect(formatMoneyWords(21)).toBe('Hai mươi mốt đồng');
    expect(formatMoneyWords(11)).toBe('Mười một đồng');
    expect(formatMoneyWords(15)).toBe('Mười lăm đồng');
    expect(formatMoneyWords(14)).toBe('Mười bốn đồng');
    expect(formatMoneyWords(34)).toBe('Ba mươi tư đồng');
    expect(formatMoneyWords(55)).toBe('Năm mươi lăm đồng');
    expect(formatMoneyWords(5)).toBe('Năm đồng');
    expect(formatMoneyWords(1005)).toBe('Một nghìn không trăm linh năm đồng');
    expect(formatMoneyWords(1000005)).toBe('Một triệu không trăm linh năm đồng');
    expect(formatMoneyWords(27324000)).toBe('Hai mươi bảy triệu ba trăm hai mươi tư nghìn đồng');
    expect(formatMoneyWords(2000000000000)).toBe('Hai nghìn tỷ đồng');
  });
  it('reads the rounded absolute value of negative or fractional amounts', () => {
    expect(formatMoneyWords(-105000)).toBe('Một trăm linh năm nghìn đồng');
    expect(formatMoneyWords(1250000.4)).toBe('Một triệu hai trăm năm mươi nghìn đồng');
    expect(formatMoneyWords(Number.NaN)).toBe(EMPTY_VALUE);
  });
});
