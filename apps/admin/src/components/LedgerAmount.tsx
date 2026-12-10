import { Amount, AMOUNT_NEGATIVE, EMPTY_VALUE, formatMoney } from '@staxi/basis';

/**
 * A money cell of an accounting table: exact zero shows "—", negatives (credit balances) red-7 with a real minus,
 * `alert` paints positive amounts red-7 too (overdue).
 */
export function LedgerAmount({ value, alert, strong }: { value: number; alert?: boolean; strong?: boolean }) {
  if (value === 0) return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{EMPTY_VALUE}</span>;
  if (alert && value > 0) {
    return <span style={{ color: AMOUNT_NEGATIVE, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontWeight: strong ? 600 : undefined }}>{formatMoney(value)}</span>;
  }
  return <Amount value={value} strong={strong} />;
}
