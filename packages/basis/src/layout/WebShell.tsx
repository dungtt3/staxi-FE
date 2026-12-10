import { Alert, Flex, theme } from 'antd';
import type { ReactNode } from 'react';

export interface WebShellProps {
  /** Page title; shown in our own top bar only when not inside the app (the app bar shows it otherwise). */
  title: string;
  /** True when opened inside the mobile app (the native app bar owns title and back). */
  inApp: boolean;
  brandName?: string;
  offline?: boolean;
  children: ReactNode;
}

/** L2 for in-app WebView pages: no web navigation; safe-area aware; offline banner. */
export function WebShell({ title, inApp, brandName, offline, children }: WebShellProps) {
  const { token } = theme.useToken();
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: token.colorBgLayout, paddingTop: 'env(safe-area-inset-top)' }}>
      {!inApp && (
        <Flex align="center" gap={12} style={{ height: 56, padding: '0 16px', background: token.colorBgContainer, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
          {brandName && <span style={{ fontWeight: 700, color: token.colorPrimary }}>{brandName}</span>}
          <span style={{ fontWeight: 600, fontSize: 16 }}>{title}</span>
        </Flex>
      )}
      {offline && <Alert type="warning" banner title="Không có kết nối mạng. Dữ liệu có thể chưa mới nhất." />}
      <div style={{ flex: 1 }}>{children}</div>
    </div>
  );
}
