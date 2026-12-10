import { Flex, Statistic, theme, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useDevice } from '@staxi/basis';

/** KPI tile body: title, value (already formatted), optional suffix and hint, icon on the right. */
export function Kpi({ title, value, suffix, icon, hint, color }: { title: string; value?: string; suffix?: ReactNode; icon: ReactNode; hint?: ReactNode; color?: string }) {
  const { token } = theme.useToken();
  const device = useDevice();
  // One line: money values must not wrap "₫" onto its own line (two tiles per row on mobile).
  const content = { color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontSize: device.mobile ? token.fontSizeLG : undefined } as const;
  return (
    <Flex justify="space-between" align="start" gap={8}>
      <div style={{ minWidth: 0 }}>
        <Statistic title={title} value={value} formatter={() => value} suffix={suffix} styles={{ content }} />
        {hint && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{hint}</Typography.Text>}
      </div>
      <div style={{ fontSize: 20, color: token.colorTextTertiary }}>{icon}</div>
    </Flex>
  );
}
