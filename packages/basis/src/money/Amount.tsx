import { formatMoney } from '../format';

/** green-8 and red-7: ≥ 4.5:1 on white (antd `colorSuccessText` is too light for amounts). */
export const AMOUNT_POSITIVE = '#237804';
export const AMOUNT_NEGATIVE = '#cf1322';

export interface AmountProps {
  value: number | null | undefined;
  /** Show `+` and colour positive amounts (wallet, ledger movements). */
  signed?: boolean;
  strong?: boolean;
}

/** Money with tabular figures; negatives in red-7 with a real minus sign. */
export function Amount({ value, signed, strong }: AmountProps) {
  const color = typeof value === 'number' && value < 0 ? AMOUNT_NEGATIVE : signed && typeof value === 'number' && value > 0 ? AMOUNT_POSITIVE : undefined;
  return (
    <span style={{ color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontWeight: strong ? 600 : undefined }}>
      {formatMoney(value, { signed })}
    </span>
  );
}
