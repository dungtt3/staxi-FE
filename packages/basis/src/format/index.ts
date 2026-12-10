import dayjs, { type ConfigType } from 'dayjs';

/** Shown for values that cannot be formatted (null, NaN, Infinity). */
export const EMPTY_VALUE = '—';
/** U+2212 MINUS SIGN: used instead of the ASCII hyphen for negative numbers. */
export const MINUS = '\u2212';

const numberFormats = new Map<number, Intl.NumberFormat>();
function numberFormat(fractionDigits: number): Intl.NumberFormat {
  let f = numberFormats.get(fractionDigits);
  if (!f) {
    f = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits });
    numberFormats.set(fractionDigits, f);
  }
  return f;
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** `1250000` → `1.250.000`; `95.8, 1` → `95,8`; negatives use a real minus sign. */
export function formatNumber(value: number | null | undefined, fractionDigits = 0): string {
  if (!isNumber(value)) return EMPTY_VALUE;
  const text = numberFormat(fractionDigits).format(Math.abs(value));
  return value < 0 && text !== numberFormat(fractionDigits).format(0) ? MINUS + text : text;
}

export interface MoneyOptions {
  /** Prefix positive amounts with `+` (wallet transactions, ledger movements). */
  signed?: boolean;
}

/** `-4536000` → `−4.536.000 ₫`; with `signed`, `50000000` → `+50.000.000 ₫`. */
export function formatMoney(value: number | null | undefined, options: MoneyOptions = {}): string {
  if (!isNumber(value)) return EMPTY_VALUE;
  const rounded = Math.round(value);
  const body = `${numberFormat(0).format(Math.abs(rounded))} ₫`;
  if (rounded < 0) return MINUS + body;
  if (options.signed && rounded > 0) return '+' + body;
  return body;
}

/** `95.8` → `95,8%`. */
export function formatPercent(value: number | null | undefined, fractionDigits = 1): string {
  return isNumber(value) ? `${formatNumber(value, fractionDigits)}%` : EMPTY_VALUE;
}

/** Weight in kg: `18000` → `18.000 kg`. */
export function formatWeight(kg: number | null | undefined): string {
  return isNumber(kg) ? `${formatNumber(kg)} kg` : EMPTY_VALUE;
}

function day(value: ConfigType) {
  const d = dayjs(value);
  return d.isValid() ? d : null;
}

/** `DD/MM/YYYY`. */
export function formatDate(value: ConfigType): string {
  return day(value)?.format('DD/MM/YYYY') ?? EMPTY_VALUE;
}

/** `HH:mm` (24h); `withSeconds` for live data. */
export function formatTime(value: ConfigType, withSeconds = false): string {
  return day(value)?.format(withSeconds ? 'HH:mm:ss' : 'HH:mm') ?? EMPTY_VALUE;
}

/** `DD/MM/YYYY HH:mm`. */
export function formatDateTime(value: ConfigType): string {
  return day(value)?.format('DD/MM/YYYY HH:mm') ?? EMPTY_VALUE;
}

/** Normalises a Vietnamese plate: `29h12345` → `29H-123.45`; returns the trimmed input when it does not look like a plate. */
export function formatPlate(raw: string): string {
  const s = raw.replace(/[\s.-]/g, '').toUpperCase();
  const m = /^(\d{2}[A-Z]{1,2}\d?)(\d{3})(\d{2})$/.exec(s);
  return m ? `${m[1]}-${m[2]}.${m[3]}` : raw.trim();
}

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
/** Scale of each 3-digit group, from the right. */
const SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

/** Reads a 3-digit group; `full` reads the hundreds even when zero ("không trăm linh năm"), for groups after a higher one. */
function readGroup(n: number, full: boolean): string[] {
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;
  const words: string[] = [];
  if (full || h > 0) {
    words.push(DIGITS[h], 'trăm');
    if (t === 0 && u > 0) words.push('linh');
  }
  if (t === 1) words.push('mười');
  else if (t > 1) words.push(DIGITS[t], 'mươi');
  if (u > 0) {
    if (u === 1 && t > 1) words.push('mốt');
    else if (u === 4 && t > 1) words.push('tư');
    else if (u === 5 && t > 0) words.push('lăm');
    else words.push(DIGITS[u]);
  }
  return words;
}

/**
 * Amount in Vietnamese words for invoices: `1250000` → `Một triệu hai trăm năm mươi nghìn đồng`,
 * `105000` → `Một trăm linh năm nghìn đồng`, `0` → `Không đồng`. Reads the rounded absolute value.
 */
export function formatMoneyWords(value: number | null | undefined): string {
  if (!isNumber(value)) return EMPTY_VALUE;
  let n = Math.round(Math.abs(value));
  if (n === 0) return 'Không đồng';
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue;
    words.push(...readGroup(groups[i], i < groups.length - 1));
    if (SCALES[i]) words.push(SCALES[i]);
  }
  const text = `${words.join(' ')} đồng`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
