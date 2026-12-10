import { ArrowLeftOutlined } from '@ant-design/icons';
import { Breadcrumb, Button, Flex, Space, Tabs, Typography, theme, type BreadcrumbProps, type TabsProps } from 'antd';
import type { ReactNode } from 'react';
import { useDevice } from './useDevice';

export interface PageContainerProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Status Tag shown next to the title. */
  status?: ReactNode;
  /** Shown from tablet up; on mobile `onBack` shows a back arrow instead. */
  breadcrumb?: BreadcrumbProps['items'];
  onBack?: () => void;
  /** Header actions on tablet/desktop (one primary button). */
  actions?: ReactNode;
  /** Header actions on mobile (an icon button or a Dropdown); defaults to `actions`. */
  actionsMobile?: ReactNode;
  tabs?: TabsProps['items'];
  activeTab?: string;
  onTabChange?: (key: string) => void;
  /** Sticky bottom action bar (forms, unsaved changes). */
  footer?: ReactNode;
  /** Narrow page (content ≤ 880px), for forms. */
  narrow?: boolean;
  /** Full-bleed: no padding, no header (maps, canvases). */
  bleed?: boolean;
  children?: ReactNode;
}

/** L3 Page: page padding, breadcrumb/back, title row, actions, tabs, gap between sections, sticky footer. */
export function PageContainer(props: PageContainerProps) {
  const { title, subtitle, status, breadcrumb, onBack, actions, actionsMobile, tabs, activeTab, onTabChange, footer, narrow, bleed, children } = props;
  const device = useDevice();
  const { token } = theme.useToken();
  if (bleed) return <div>{children}</div>;
  const pad = device.mobile ? token.padding : token.paddingLG;
  const gap = device.mobile ? token.margin : token.marginLG;
  const headerActions = device.mobile ? (actionsMobile ?? actions) : actions;
  return (
    <div style={{ padding: pad, paddingBottom: footer ? 0 : pad, maxWidth: narrow ? 880 + pad * 2 : undefined, margin: narrow ? '0 auto' : undefined }}>
      {!device.mobile && breadcrumb && <Breadcrumb items={breadcrumb} style={{ marginBottom: 12 }} />}
      {title && (
        <Flex align="center" justify="space-between" gap={12} wrap style={{ marginBottom: tabs ? 4 : gap }}>
          <Flex align="center" gap={8} style={{ minWidth: 0 }}>
            {device.mobile && onBack && <Button type="text" icon={<ArrowLeftOutlined />} aria-label="Quay lại" onClick={onBack} />}
            <div style={{ minWidth: 0 }}>
              <Flex align="center" gap={8} wrap>
                <Typography.Title level={device.mobile ? 4 : 3} style={{ margin: 0 }}>
                  {title}
                </Typography.Title>
                {status}
              </Flex>
              {subtitle && <Typography.Text type="secondary">{subtitle}</Typography.Text>}
            </div>
          </Flex>
          {headerActions && <Space wrap>{headerActions}</Space>}
        </Flex>
      )}
      {tabs && <Tabs items={tabs} activeKey={activeTab} onChange={onTabChange} style={{ marginBottom: device.mobile ? 4 : 8 }} />}
      <Flex vertical gap={gap}>
        {children}
      </Flex>
      {footer && (
        <div
          style={{
            position: 'sticky',
            bottom: 0,
            zIndex: 5,
            margin: `${gap}px -${pad}px 0`,
            padding: `${device.mobile ? 12 : 16}px ${pad}px`,
            paddingBottom: `calc(${device.mobile ? 12 : 16}px + env(safe-area-inset-bottom))`,
            background: token.colorBgContainer,
            borderTop: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          {footer}
        </div>
      )}
    </div>
  );
}
