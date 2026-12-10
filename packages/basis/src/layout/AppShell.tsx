import { MenuOutlined } from '@ant-design/icons';
import { Button, Drawer, Flex, Layout, Menu, theme, type MenuProps } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import { useTenant } from '../tenant/TenantContext';
import { TenantSwitch } from './TenantSwitch';
import { useDevice } from './useDevice';

type NavItems = NonNullable<MenuProps['items']>;

export interface AppShellProps {
  brand: { name: string; mark?: ReactNode };
  /** Navigation items (antd Menu items); keys are what `onNavigate` receives. */
  nav: NavItems;
  selectedKey?: string;
  /** Submenu keys to open on desktop (e.g. the parent of `selectedKey`). */
  openKeys?: string[];
  onNavigate: (key: string) => void;
  /** Right side of the header: search, notifications, account menu. */
  headerExtra?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

function BrandMark({ name, mark, collapsed }: { name: string; mark?: ReactNode; collapsed?: boolean }) {
  const { token } = theme.useToken();
  return (
    <Flex align="center" gap={8} style={{ height: 64, padding: collapsed ? 0 : '0 20px', justifyContent: collapsed ? 'center' : 'flex-start' }}>
      {mark ?? (
        <span style={{ width: 28, height: 28, borderRadius: token.borderRadius, background: token.colorPrimary, color: token.colorTextLightSolid, display: 'grid', placeItems: 'center', fontWeight: 700 }}>
          {name.charAt(0)}
        </span>
      )}
      {!collapsed && <span style={{ fontWeight: 600, fontSize: 16, color: token.colorTextHeading }}>{name}</span>}
    </Flex>
  );
}

/**
 * L2 Shell: Sider (desktop 200px, tablet 80px rail) or Drawer (mobile), Header with the tenant switcher
 * and a 3px tenant-colour strip, Content, Footer (not on mobile).
 */
export function AppShell({ brand, nav, selectedKey, openKeys, onNavigate, headerExtra, footer, children }: AppShellProps) {
  const device = useDevice();
  const { token } = theme.useToken();
  const { tenant } = useTenant();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [open, setOpen] = useState<string[]>(openKeys ?? []);
  const openKeysSig = (openKeys ?? []).join('|');
  // Keep the parent of the current page open (the Sider may mount before breakpoints settle).
  useEffect(() => {
    if (openKeysSig && !device.tablet) setOpen((prev) => Array.from(new Set([...prev, ...openKeysSig.split('|')])));
  }, [openKeysSig, device.tablet]);
  // Collapsed rail (tablet): submenus open as popups, so start closed.
  useEffect(() => {
    if (device.tablet) setOpen([]);
  }, [device.tablet]);

  const menu = (
    <Menu
      mode="inline"
      inlineCollapsed={device.tablet}
      selectedKeys={selectedKey ? [selectedKey] : []}
      openKeys={open}
      onOpenChange={setOpen}
      items={nav}
      style={{ borderInlineEnd: 0 }}
      onClick={(e) => {
        setDrawerOpen(false);
        onNavigate(e.key);
      }}
    />
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!device.mobile && (
        <Layout.Sider theme="light" width={200} collapsed={device.tablet} collapsedWidth={80} style={{ borderInlineEnd: `1px solid ${token.colorBorderSecondary}` }}>
          <BrandMark name={brand.name} mark={brand.mark} collapsed={device.tablet} />
          {menu}
        </Layout.Sider>
      )}
      {device.mobile && (
        <Drawer open={drawerOpen} placement="left" size={280} onClose={() => setDrawerOpen(false)} closable={false} title={<BrandMark name={brand.name} mark={brand.mark} />} styles={{ body: { padding: 0 }, header: { padding: 0 } }}>
          <div style={{ padding: '8px 16px 12px' }}>
            <TenantSwitch block />
          </div>
          {menu}
        </Drawer>
      )}
      <Layout>
        <Layout.Header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            height: device.mobile ? 56 : 64,
            lineHeight: 'normal',
            padding: device.mobile ? '0 8px 0 4px' : '0 24px',
            background: token.colorBgContainer,
            borderTop: `3px solid ${tenant.color}`,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            display: 'flex',
            alignItems: 'center',
            gap: device.mobile ? 4 : 12,
          }}
        >
          {device.mobile && <Button type="text" icon={<MenuOutlined />} aria-label="Mở menu" onClick={() => setDrawerOpen(true)} />}
          <TenantSwitch short={device.mobile} />
          <div style={{ flex: 1 }} />
          {headerExtra}
        </Layout.Header>
        <Layout.Content>{children}</Layout.Content>
        {!device.mobile && footer && <Layout.Footer style={{ textAlign: 'center', padding: '12px 24px', color: token.colorTextTertiary, fontSize: 12 }}>{footer}</Layout.Footer>}
      </Layout>
    </Layout>
  );
}
