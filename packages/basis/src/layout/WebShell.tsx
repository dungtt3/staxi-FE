import { Alert, Flex, theme } from 'antd';
import type { ReactNode } from 'react';

export interface WebShellProps {
  /** Page title; shown in our own top bar only when not inside the app (the app bar shows it otherwise). */
  title: string;
  /** True when opened inside the mobile app (the native app bar owns title and back). */
  inApp: boolean;
  brandName?: string;
  offline?: boolean;
  /** Offline banner text (defaults to a generic "data may be stale" message). */
  offlineText?: ReactNode;
  /** Sticky bottom action bar (one primary action), padded above the safe area. */
  footer?: ReactNode;
  /** Max width of the content and footer column (centred); full width when omitted. */
  contentWidth?: number;
  children: ReactNode;
}

/** L2 for in-app WebView pages: no web navigation; safe-area aware; offline banner; optional sticky footer. */
export function WebShell({ title, inApp, brandName, offline, offlineText, footer, contentWidth, children }: WebShellProps) {
  const { token } = theme.useToken();
  const column = contentWidth ? { maxWidth: contentWidth, margin: '0 auto', width: '100%' } : undefined;
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: token.colorBgLayout, paddingTop: 'env(safe-area-inset-top)' }}>
      {!inApp && (
        <Flex align="center" gap={12} data-testid="webshell-topbar" style={{ height: 56, padding: '0 16px', background: token.colorBgContainer, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
          {brandName && <span style={{ fontWeight: 700, color: token.colorPrimary }}>{brandName}</span>}
          <span style={{ fontWeight: 600, fontSize: 16 }}>{title}</span>
        </Flex>
      )}
      {offline && <Alert type="warning" banner title={offlineText ?? 'Không có kết nối mạng. Dữ liệu có thể chưa mới nhất.'} />}
      <div style={{ flex: 1, ...column }}>{children}</div>
      {footer && (
        <div
          data-testid="webshell-footer"
          style={{
            position: 'sticky',
            bottom: 0,
            zIndex: 5,
            padding: '12px 16px',
            paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
            background: token.colorBgContainer,
            borderTop: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <div style={column}>{footer}</div>
        </div>
      )}
    </div>
  );
}
