import { Flex, theme, Typography } from 'antd';

export interface BarDatum {
  key: string;
  /** Axis label under the bar. */
  label: string;
  value: number;
  /** Text above the bar; defaults to the value as a number. */
  valueLabel: string;
  /** Screen-reader text for the bar, e.g. "10/12/2026: 6 chuyến". */
  ariaLabel: string;
  /** Emphasised bar (today, the current month): darker colour and bold label, never colour alone. */
  highlight?: boolean;
}

export interface BarChartProps {
  data: BarDatum[];
  /** Accessible name of the chart (list). */
  label: string;
  /** Height of the chart area in px. */
  height?: number;
}

/**
 * Library-free bar chart drawn with flex columns: every bar carries its value and its label as text,
 * so the chart reads without colour; exposed as a list for screen readers.
 */
export function BarChart({ data, label, height = 180 }: BarChartProps) {
  const { token } = theme.useToken();
  const max = Math.max(1, ...data.map((d) => d.value));
  const barArea = height - 60;
  return (
    <Flex align="end" gap={8} style={{ height }} role="list" aria-label={label}>
      {data.map((d) => (
        <Flex key={d.key} vertical align="center" justify="end" style={{ flex: 1, height: '100%', minWidth: 0 }} role="listitem" aria-label={d.ariaLabel}>
          <Typography.Text style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{d.valueLabel}</Typography.Text>
          <div
            style={{
              width: '100%',
              maxWidth: 40,
              height: `${(Math.max(0, d.value) / max) * barArea}px`,
              minHeight: 2,
              borderRadius: `${token.borderRadiusSM}px ${token.borderRadiusSM}px 0 0`,
              background: d.highlight ? token.colorPrimary : token.colorPrimaryBorder,
            }}
          />
          <Typography.Text type={d.highlight ? undefined : 'secondary'} strong={d.highlight} style={{ fontSize: 12, marginTop: 4, whiteSpace: 'nowrap' }}>
            {d.label}
          </Typography.Text>
        </Flex>
      ))}
    </Flex>
  );
}
